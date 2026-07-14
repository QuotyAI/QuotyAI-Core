import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { BusinessEntityDoc } from '../../storage/businesses/business-storage.js';
import { SalesAssistantQuickConfigDoc } from '../../collections/assistants.collections.js';
import { PitchIntensity, HandoverSensitivity, SkillLanguage } from '../../schemas/enums.schema.js';
import { AssistantTone } from '../../schemas/enums.schema.js';
import { Currency } from '../../handbooks/currencies.handbook.js';
import { CountriesDefaultValuesService } from '../../handbooks/countries-default-values.handbook.js';
import { TenantStorage } from '../../storage/tenant-storage.js';
import { BusinessStorage } from '../../storage/businesses/business-storage.js';
import { CrossTenantAnalyticalEventType } from '../../schemas/enums.schema.js';
import { CrossTenantAnalyticalEventService } from '../cross-tenant-analytical-event.service.js';
import { CreateBusinessEntity } from '../../schemas/businesses/business-entities.schema.js';
import { SalesAssistantSkillScaffoldService } from '../assistants/sales-assistant-skill-scaffold.service.js';

@injectable()
export class BusinessesService {
  private readonly logger = getLogger(BusinessesService.name);

  constructor(
    private readonly businessStorage: BusinessStorage,
    private readonly countriesDefaultValuesService: CountriesDefaultValuesService,
    private readonly tenantStorage: TenantStorage,
    private readonly analyticalEventService: CrossTenantAnalyticalEventService,
    private readonly skillScaffoldService: SalesAssistantSkillScaffoldService,
  ) {
    this.logger.info('BusinessesService initialized');
  }

  async createBusinessEntity(
    tenantId: ObjectId,
    createDto: Partial<CreateBusinessEntity>,
  ): Promise<BusinessEntityDoc> {
    const tenant = await this.tenantStorage.getTenantById(tenantId);

    const enhancedDto = { ...createDto } as CreateBusinessEntity;

    let preferredLanguageCode: string | undefined;
    if (tenant?.countryCode) {
      const countryDefaults = this.countriesDefaultValuesService.getDefaultsForCountry(tenant.countryCode);
      preferredLanguageCode = countryDefaults.languageCode;

      if (!enhancedDto.timezone) enhancedDto.timezone = countryDefaults.timezone;
      if (!enhancedDto.currencyCode) enhancedDto.currencyCode = countryDefaults.currency as Currency;
      if (!enhancedDto.skillsPrimaryLanguageCode) enhancedDto.skillsPrimaryLanguageCode = countryDefaults.languageCode as SkillLanguage;
    }

    if (!enhancedDto.salesAssistantQuickConfig) {
      enhancedDto.salesAssistantQuickConfig = {
        canQuote: true,
        checkExternalAvailability: true,
        impersonateHumanAssistant: false,
        makeReservations: true,
        provideIntroduction: true,
        displayAssistantName: enhancedDto.name,
        displayBusinessName: enhancedDto.name,
        tone: AssistantTone.PROFESSIONAL,
        pitchIntensity: PitchIntensity.NORMAL,
        handoverSensitivity: HandoverSensitivity.DEFAULT,
        preferredLanguageCode,
      };
    }

    const createInput = enhancedDto as Omit<BusinessEntityDoc, '_id' | 'tenantId' | 'createdAt'>;
    const businessEntity = await this.businessStorage.createBusinessEntity(tenantId, createInput);

    this.analyticalEventService.createEvent(
      CrossTenantAnalyticalEventType.BUSINESS_ENTITY_CREATED,
      { businessEntityId: businessEntity._id.toString(), name: businessEntity.name },
      tenantId,
    );

    try {
      this.logger.info(`[BusinessesService] Scaffolding starter skills for business entity: ${businessEntity._id}`);
      await this.skillScaffoldService.scaffoldStarterSkills({
        tenantId,
        businessEntityId: businessEntity._id,
        industry: businessEntity.primaryIndustry,
        secondaryIndustries: businessEntity.secondaryIndustries,
        languageCode: businessEntity.skillsPrimaryLanguageCode,
      });
      this.logger.info(`[BusinessesService] Starter skills scaffolded for business entity: ${businessEntity._id}`);
    } catch (error) {
      this.logger.error(`[BusinessesService] Failed to scaffold starter skills: ${error instanceof Error ? error.message : String(error)}`, error as Error);
    }

    return businessEntity;
  }

  async getBusinessEntitiesByIds(tenantId: ObjectId, ids: ObjectId[]): Promise<BusinessEntityDoc[]> {
    const validIds = ids.filter(id => ObjectId.isValid(id));
    if (validIds.length === 0) return [];

    const results = await Promise.all(
      validIds.map(id => this.businessStorage.getBusinessEntityById(tenantId, id)),
    );

    return results.filter((doc): doc is BusinessEntityDoc => doc !== null);
  }

  async ensureBusinessEntityExists(
    tenantId: ObjectId,
    name: string,
    additionalData?: Partial<CreateBusinessEntity>,
  ): Promise<BusinessEntityDoc> {
    let businessEntity = await this.businessStorage.findBusinessEntityByName(tenantId, name);

    if (!businessEntity) {
      businessEntity = await this.createBusinessEntity(tenantId, { name, ...additionalData });
    }

    return businessEntity;
  }
}
