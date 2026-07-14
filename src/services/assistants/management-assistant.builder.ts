import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { ManagementAssistantStorage } from '../../storage/assistants/management-assistant-storage.js';
import { BusinessStorage } from '../../storage/businesses/business-storage.js';
import { ManagementBusinessAssistant, ManagementBusinessAssistantSchema, BusinessEntityManagementConfig } from '../../schemas/assistants/management-assistants.schema.js';

@injectable()
export class ManagementAssistantBuilderService {
  private readonly logger = getLogger(ManagementAssistantBuilderService.name);

  constructor(
    private readonly managementAssistantStorage: ManagementAssistantStorage,
    private readonly businessStorage: BusinessStorage,
  ) {
    this.logger.info('ManagementBusinessAssistantBuilderService initialized');
  }

  async buildNew(businessEntityId: ObjectId, tenantId: ObjectId): Promise<ManagementBusinessAssistant> {
    this.logger.info(`Building new management assistant for business entity: ${businessEntityId}`);

    if (!ObjectId.isValid(businessEntityId)) {
      throw new Error('Business entity not found');
    }

    const businessEntity = await this.businessStorage.getBusinessEntityById(tenantId, businessEntityId);
    if (!businessEntity) {
      throw new Error('Business entity not found');
    }

    const managementConfigSnapshot: BusinessEntityManagementConfig = {
      whitelistedUserHandles: businessEntity.managementConfig?.whitelistedUserHandles || [],
      notifyHandoverEvents: businessEntity.managementConfig?.notifyHandoverEvents || false,
      handoverEventReceivers: [],
    };

    try {
      const created = await this.managementAssistantStorage.createManagementAssistant({
        tenantId,
        businessEntityId,
        name: `${businessEntity.name} - Management Assistant`,
        description: `${businessEntity.name} - Management Assistant for receipts and accounting`,
        preferredLanguageCode: businessEntity.currency ? 'en' : undefined,
        isActive: true,
        managementConfigSnapshot,
        notificationSettings: [],
      });

      const createdAssistant = await this.managementAssistantStorage.findManagementAssistantById(created._id);
      if (!createdAssistant || createdAssistant.tenantId.toString() !== tenantId.toString()) {
        throw new Error('Failed to retrieve created management business assistant');
      }

      this.logger.info(`Successfully created management assistant: ${created._id}`);
      return ManagementBusinessAssistantSchema.parse(createdAssistant);
    } catch (error) {
      this.logger.error(`Failed to build management assistant: ${error instanceof Error ? error.message : String(error)}`, error as Error);
      throw error;
    }
  }
}
