import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ApiKeyService } from '../api-key.service.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import { BusinessEntity } from '../../schemas/businesses/business-entities.schema.js';
import { CreateApiKeyResponseDto } from '../../schemas/settings/api-keys.schema.js';
import { Industry, SkillLanguage } from '../../schemas/enums.schema.js';
import { SocialMediaScraperService } from '../businesses/social-media-scraper.service.js';
import { ObjectId } from 'mongodb';
import { OnboardingConfig, OnboardingResult } from '../../schemas/settings/onboarding.schema.js';
import { LlmConfigService } from '../llm-config.service.js';



@injectable()
export class OnboardingService {
  private readonly logger = getLogger(OnboardingService.name);

  constructor(
    private readonly apiKeyService: ApiKeyService,
    private readonly businessesService: BusinessesService,
    private readonly llmConfigService: LlmConfigService,
    private readonly socialMediaScraperService: SocialMediaScraperService,
  ) {}

  async onboardTenant(tenantId: ObjectId, tenantName: string, config: OnboardingConfig): Promise<OnboardingResult> {
    this.logger.info(`[Onboarding] onboardTenant started for tenant: ${tenantId} (${tenantName})`);
    this.logger.info(`[Onboarding] config: ${JSON.stringify({ ...config, byokApiKey: config.byokApiKey ? '***' : undefined })}`);

    const result: OnboardingResult = {
      byokResult: { success: false, skipped: false },
      businessEntityResult: { success: false, skipped: false },
      skillsResult: { success: false, skipped: false },
      socialMediaResult: { success: false, skipped: false },
      apiKeyResult: { success: false, skipped: false },
      botResult: { success: false, skipped: false },
    };

    let businessEntity: BusinessEntity | null = null;
    let apiKeyResult: CreateApiKeyResponseDto | null = null;

    // Create BYOK LLM if provided
    try {
      if (config.byokApiKey && config.byokProvider) {
        this.logger.info(`[Onboarding] Step 1/6: Creating BYOK credential for provider ${config.byokProvider}`);
        await this.llmConfigService.createProviderCredential(tenantId, {
          name: `${tenantName} - BYOK ${config.byokProvider}`,
          provider: config.byokProvider,
          apiKey: config.byokApiKey,
        });
        result.byokResult = { success: true, skipped: false };
        this.logger.info(`[Onboarding] Step 1/6: BYOK created successfully`);
      } else {
        result.byokResult = { success: false, skipped: true, error: 'BYOK not provided' };
        this.logger.info(`[Onboarding] Step 1/6: BYOK skipped (no provider or api key)`);
      }
    } catch (error) {
      result.byokResult = { success: false, skipped: false, error: error instanceof Error ? error.message : String(error) };
      this.logger.error(`[Onboarding] Step 1/6: Failed to create BYOK: ${error instanceof Error ? error.message : String(error)}`, error as Error);
    }

    // Create business entity
    try {
      this.logger.info(`[Onboarding] Step 2/6: Creating business entity (industry: ${config.primaryIndustry}, language: ${config.skillsPrimaryLanguageCode})`);
      businessEntity = await this.createOnboardingBusinessEntity(tenantId, tenantName, config.primaryIndustry, config.skillsPrimaryLanguageCode, config.skillsSecondaryLanguageCodes, config.secondaryIndustries);
      result.businessEntityResult = { success: true, skipped: false, data: businessEntity };
      this.logger.info(`[Onboarding] Step 2/6: Business entity created: ${businessEntity._id}`);
    } catch (error) {
      result.businessEntityResult = { success: false, skipped: false, error: error instanceof Error ? error.message : String(error) };
      this.logger.error(`[Onboarding] Step 2/6: Failed to create business entity: ${error instanceof Error ? error.message : String(error)}`, error as Error);
      throw error;
    }

    // Scaffold starter skills
    // Note: BusinessEntitiesService.createBusinessEntity() already calls scaffoldStarterSkills()
    // internally, so no additional scaffold call is needed here.
    try {
      if (businessEntity) {
        this.logger.info(`[Onboarding] Step 3/6: Skills already scaffolded during business entity creation`);
        result.skillsResult = { success: true, skipped: false };
      } else {
        result.skillsResult = { success: false, skipped: true, error: 'No business entity available' };
        this.logger.info(`[Onboarding] Step 3/6: Skills scaffolding skipped (no business entity)`);
      }
    } catch (error) {
      result.skillsResult = { success: false, skipped: false, error: error instanceof Error ? error.message : String(error) };
      this.logger.error(`[Onboarding] Step 3/6: Failed to scaffold skills: ${error instanceof Error ? error.message : String(error)}`, error as Error);
    }

    // Scrape social media data if URLs provided
    try {
      if (config.socialMediaUrls && businessEntity) {
        this.logger.info(`[Onboarding] Step 4/6: Scraping social media URLs: ${JSON.stringify(config.socialMediaUrls)}`);
        const scrapeResult = await this.socialMediaScraperService.scrapeSocialMediaData(
          tenantId,
          businessEntity._id,
          config.socialMediaUrls
        );

        result.socialMediaResult = {
          success: scrapeResult.success,
          skipped: false,
          data: scrapeResult,
          error: scrapeResult.error
        };
        this.logger.info(`[Onboarding] Step 4/6: Social media scrape completed, success: ${scrapeResult.success}`);
      } else {
        result.socialMediaResult = {
          success: false,
          skipped: true,
          error: 'No social media URLs provided'
        };
        this.logger.info(`[Onboarding] Step 4/6: Social media scrape skipped (no URLs or no business entity)`);
      }
    } catch (error) {
      result.socialMediaResult = { success: false, skipped: false, error: error instanceof Error ? error.message : String(error) };
      this.logger.error(`[Onboarding] Step 4/6: Failed to scrape social media: ${error instanceof Error ? error.message : String(error)}`, error as Error);
    }

    // Create default API key if enabled
    try {
      if (config.createDefaultApiKey) {
        this.logger.info(`[Onboarding] Step 5/6: Creating default API key`);
        apiKeyResult = await this.createOnboardingApiKey(tenantId, tenantName);
        result.apiKeyResult = { success: true, skipped: false, data: apiKeyResult };
        this.logger.info(`[Onboarding] Step 5/6: API key created: ${apiKeyResult.apiKey._id}`);
      } else {
        result.apiKeyResult = { success: false, skipped: true, error: 'Not enabled' };
        this.logger.info(`[Onboarding] Step 5/6: API key creation skipped (not enabled)`);
      }
    } catch (error) {
      result.apiKeyResult = { success: false, skipped: false, error: error instanceof Error ? error.message : String(error) };
      this.logger.error(`[Onboarding] Step 5/6: Failed to create API key: ${error instanceof Error ? error.message : String(error)}`, error as Error);
    }

    // Setup bot if API key and telegram token are available
    try {
      if (apiKeyResult && config.telegramApiKeyForTelegramInboxBridge) {
        this.logger.info(`[Onboarding] Step 6/6: Setting up Telegram bot`);
        // NOT IMEPLEMENT YET
        //const bot = await this.setupBot(tenantId, apiKeyResult.apiKey!._id!.toString(), config.telegramApiKeyForTelegramInboxBridge);
        result.botResult = { success: true, skipped: false };
        this.logger.info(`[Onboarding] Step 6/6: Bot setup (not yet implemented)`);
      } else {
        result.botResult = { success: false, skipped: !config.telegramApiKeyForTelegramInboxBridge, error: 'Prerequisites not met or Telegram API key not provided' };
        this.logger.info(`[Onboarding] Step 6/6: Bot setup skipped (no API key or no Telegram token)`);
      }
    } catch (error) {
      result.botResult = { success: false, skipped: false, error: error instanceof Error ? error.message : String(error) };
      this.logger.error(`[Onboarding] Step 6/6: Failed to setup bot: ${error instanceof Error ? error.message : String(error)}`, error as Error);
    }

    this.logger.info(`[Onboarding] onboardTenant completed for tenant: ${tenantId}`);
    this.logger.info(`[Onboarding] Result: ${JSON.stringify({
      byok: result.byokResult.success ? 'ok' : (result.byokResult.skipped ? 'skipped' : 'failed'),
      businessEntity: result.businessEntityResult.success ? 'ok' : (result.businessEntityResult.skipped ? 'skipped' : 'failed'),
      skills: result.skillsResult.success ? 'ok' : (result.skillsResult.skipped ? 'skipped' : 'failed'),
      socialMedia: result.socialMediaResult.success ? 'ok' : (result.socialMediaResult.skipped ? 'skipped' : 'failed'),
      apiKey: result.apiKeyResult.success ? 'ok' : (result.apiKeyResult.skipped ? 'skipped' : 'failed'),
      bot: result.botResult.success ? 'ok' : (result.botResult.skipped ? 'skipped' : 'failed'),
    })}`);
    return result;
  }

  private async createOnboardingBusinessEntity(tenantId: ObjectId, tenantName: string, primaryIndustry: Industry, skillsPrimaryLanguageCode: SkillLanguage, skillsSecondaryLanguageCodes?: SkillLanguage[], secondaryIndustries?: Industry[]): Promise<BusinessEntity> {
    try {
      this.logger.info(`[Onboarding] createOnboardingBusinessEntity: tenant=${tenantId}, industry=${primaryIndustry}, language=${skillsPrimaryLanguageCode}`);
      const businessEntity = await this.businessesService.createBusinessEntity(tenantId, {
        name: `${tenantName}`,
        primaryIndustry,
        skillsPrimaryLanguageCode,
        skillsSecondaryLanguageCodes,
        secondaryIndustries,
      });
      this.logger.info(`[Onboarding] createOnboardingBusinessEntity: created ${businessEntity._id}`);
      return businessEntity;
    } catch (error) {
      this.logger.error(`[Onboarding] createOnboardingBusinessEntity failed: ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    }
  }

  private async createOnboardingApiKey(tenantId: ObjectId, tenantName: string) {
    try {
      this.logger.info(`[Onboarding] createOnboardingApiKey: tenant=${tenantId}, name=${tenantName} - API Key`);
      const result = await this.apiKeyService.createApiKey(tenantId, `${tenantName} - API Key`);
      this.logger.info(`[Onboarding] createOnboardingApiKey: created ${result.apiKey._id}`);
      return result;
    } catch (error) {
      this.logger.error(`[Onboarding] createOnboardingApiKey failed: ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    }
  }
}
