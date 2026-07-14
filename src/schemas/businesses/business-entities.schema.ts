import { z } from 'zod';
import { CurrencySchema, IndustrySchema, SkillLanguageSchema } from '../enums.schema.js';
import { SocialMediaDataSchema } from './social-media.schema.js';
import { MongoDbIdParamSchema } from '../common.schema.js';
import { SalesAssistantQuickConfigSchema } from '../assistants/sales-assistants.schema.js';
import { BusinessEntityManagementConfigSchema, NotificationReceiverSettingsSchema } from '../assistants/management-assistants.schema.js';

/**
 * Business Entity Code Base Head schema
 */
export const BusinessCodeBaseEnvironmentHeadSchema = z.object({
    currentGenerationId: MongoDbIdParamSchema.meta({ description: 'Current generation ID' }),
    lockThreadId: z.string().optional().meta({ description: 'Thread holding the advisory lock' }),
    lockAcquiredAt: z.date().optional().meta({ description: 'When the lock was acquired' }),
}).strip().meta({ ref: 'BusinessCodeBaseEnvironmentHead' });

export const BusinessCodeBaseHeadSchema = z.object({
    environments: z.record(z.string(), BusinessCodeBaseEnvironmentHeadSchema).meta({ description: 'Environment pointers' }),
}).strip().meta({ ref: 'BusinessCodeBaseHead' });

/**
 * Business Entity schema
 */
export const BusinessEntitySchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Business Entity ID' }),
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
    name: z.string().meta({ description: 'Business entity name' }),
    primaryIndustry: IndustrySchema.meta({ description: 'Primary industry' }),
    secondaryIndustries: z.array(IndustrySchema).optional().meta({ description: 'Secondary industries' }),
    currency: CurrencySchema.optional().meta({ description: 'Currency code' }),
    timezone: z.string().optional().meta({ description: 'Timezone' }),
    customAttributes: z.record(z.string(), z.unknown()).optional().meta({ description: 'Custom user-defined attributes (e.g. allow_discounts, max_order_limit)' }),
    salesAssistantQuickConfig: SalesAssistantQuickConfigSchema.optional().meta({ description: 'Sales assistant quick config' }),
    managementConfig: BusinessEntityManagementConfigSchema.optional().meta({ description: 'Management config' }),
    notificationSettings: z.array(NotificationReceiverSettingsSchema).optional().meta({ description: 'Notification settings' }),
    codeBase: BusinessCodeBaseHeadSchema.optional().meta({ description: 'Code base environment pointers' }),
    skillsPrimaryLanguageCode: SkillLanguageSchema.meta({ description: 'Primary ISO 639-1 language code for the business skills. Must be set before the first skill can be created.' }),
    skillsSecondaryLanguageCodes: z.array(SkillLanguageSchema).optional().meta({ description: 'Additional ISO 639-1 target language codes the business wants to support for skills (translations).' }),
    createdAt: z.date().meta({ description: 'Creation date' }),
    updatedAt: z.date().optional().meta({ description: 'Update date' }),
    deletedAt: z.date().optional().meta({ description: 'Deletion date' }),
}).strip().meta({ ref: 'BusinessEntity' });

/**
 * Create Business Entity request schema
 */
export const CreateBusinessEntitySchema = z.object({
    name: z.string().meta({ description: 'Business entity name' }),
    primaryIndustry: IndustrySchema.meta({ description: 'Primary industry' }),
    secondaryIndustries: z.array(IndustrySchema).optional().meta({ description: 'Secondary industries' }),
    currencyCode: CurrencySchema.optional().meta({ description: 'Currency code' }),
    timezone: z.string().optional().meta({ description: 'Timezone' }),
    customAttributes: z.record(z.string(), z.unknown()).optional().meta({ description: 'Custom user-defined attributes (e.g. allow_discounts, max_order_limit)' }),
    salesAssistantQuickConfig: SalesAssistantQuickConfigSchema.optional().meta({ description: 'Sales assistant quick config' }),
    skillsPrimaryLanguageCode: SkillLanguageSchema.meta({ description: 'Primary ISO 639-1 language code for the business skills.' }),
    skillsSecondaryLanguageCodes: z.array(SkillLanguageSchema).optional().meta({ description: 'Additional ISO 639-1 target language codes for skills (translations).' }),
}).meta({ ref: 'CreateBusinessEntity' });

/**
 * Update Business Entity Name request schema
 */
export const UpdateBusinessEntityNameSchema = z.object({
    name: z.string().meta({ description: 'New business entity name' }),
}).meta({ ref: 'UpdateBusinessEntityName' });

/**
 * Update Business Entity Industries request schema
 */
export const UpdateBusinessEntityIndustriesSchema = z.object({
    primaryIndustry: IndustrySchema.meta({ description: 'Primary industry' }),
    secondaryIndustries: z.array(IndustrySchema).optional().meta({ description: 'Secondary industries' }),
}).meta({ ref: 'UpdateBusinessEntityIndustries' });

/**
 * Update Business Entity Currencies request schema
 */
export const UpdateBusinessEntityCurrenciesSchema = z.object({
    currencyCode: CurrencySchema.meta({ description: 'Currency code' }),
}).meta({ ref: 'UpdateBusinessEntityCurrencies' });

/**
 * Update Business Entity Timezone request schema
 */
export const UpdateBusinessEntityTimezoneSchema = z.object({
    timezone: z.string().meta({ description: 'Timezone' }),
}).meta({ ref: 'UpdateBusinessEntityTimezone' });

/**
 * Update Business Entity Fact Files Languages request schema.
 * Distinct from `salesAssistantQuickConfig.preferredLanguageCode` (which is
 * for the chat-sales flow); these fields are for the fact files management flow.
 */
export const UpdateBusinessEntityLanguagesSchema = z.object({
    skillsPrimaryLanguageCode: SkillLanguageSchema.meta({ description: 'Primary ISO 639-1 language code for the business skills' }),
    skillsSecondaryLanguageCodes: z.array(SkillLanguageSchema).optional().meta({ description: 'Optional secondary ISO 639-1 language codes' }),
}).meta({ ref: 'UpdateBusinessEntityLanguages' });

/**
 * Update Business Entity Sales Assistant Config request schema
 */
export const UpdateBusinessEntitySalesAssistantQuickConfigSchema = z.object({
    salesAssistantQuickConfig: SalesAssistantQuickConfigSchema,
}).meta({ ref: 'UpdateBusinessEntitySalesAssistantQuickConfig' });

/**
 * Update Business Entity Custom Attributes request schema
 */
export const UpdateBusinessEntityCustomAttributesSchema = z.object({
    attributes: z.record(z.string(), z.unknown()).meta({ description: 'Custom attributes to merge' }),
}).meta({ ref: 'UpdateBusinessEntityCustomAttributes' });

/**
 * Business Entity Summary Currency schema
 */
export const BusinessEntityCurrencySchema = z.object({
    currency: CurrencySchema.meta({ description: 'Currency code' }),
    dailyTotalIncome: z.number().meta({ description: 'Daily total income' }),
    dailyTotalExpenses: z.number().meta({ description: 'Daily total expenses' }),
}).meta({ ref: 'BusinessEntityCurrency' });

/**
 * Business Entity Summary schema
 */
export const BusinessEntitySummarySchema = z.object({
    businessEntity: BusinessEntitySchema,
    todayReceiptsCount: z.number().meta({ description: 'Today receipts count' }),
    currencies: z.array(BusinessEntityCurrencySchema).meta({ description: 'Currencies breakdown' }),
}).strip().meta({ ref: 'BusinessEntitySummary' });

// Type exports
export type BusinessEntity = z.infer<typeof BusinessEntitySchema>;
export type BusinessCodeBaseEnvironmentHead = z.infer<typeof BusinessCodeBaseEnvironmentHeadSchema>;
export type BusinessCodeBaseHead = z.infer<typeof BusinessCodeBaseHeadSchema>;
export type CreateBusinessEntity = z.infer<typeof CreateBusinessEntitySchema>;
export type UpdateBusinessEntityName = z.infer<typeof UpdateBusinessEntityNameSchema>;
export type UpdateBusinessEntityIndustries = z.infer<typeof UpdateBusinessEntityIndustriesSchema>;
export type UpdateBusinessEntityCurrencies = z.infer<typeof UpdateBusinessEntityCurrenciesSchema>;
export type UpdateBusinessEntityTimezone = z.infer<typeof UpdateBusinessEntityTimezoneSchema>;
export type UpdateBusinessEntityLanguages = z.infer<typeof UpdateBusinessEntityLanguagesSchema>;
export type UpdateBusinessEntitySalesAssistantQuickConfig = z.infer<typeof UpdateBusinessEntitySalesAssistantQuickConfigSchema>;
export type UpdateBusinessEntityCustomAttributes = z.infer<typeof UpdateBusinessEntityCustomAttributesSchema>;
export type BusinessEntitySummary = z.infer<typeof BusinessEntitySummarySchema>;
export type BusinessEntityCurrency = z.infer<typeof BusinessEntityCurrencySchema>;

/**
 * Social Media URLs schema
 */
export const SocialMediaUrlsSchema = z.object({
    facebook: z.string().optional().meta({ description: 'Facebook page URL' }),
    instagram: z.string().optional().meta({ description: 'Instagram profile URL' }),
    tiktok: z.string().optional().meta({ description: 'TikTok profile URL' }),
}).meta({ ref: 'SocialMediaUrls' });

export type SocialMediaUrls = z.infer<typeof SocialMediaUrlsSchema>;

/**
 * Facebook Data schema
 */
export const FacebookDataSchema = z.object({
    pageId: z.string().optional().meta({ description: 'Facebook page ID' }),
    name: z.string().optional().meta({ description: 'Facebook page name' }),
    description: z.string().optional().meta({ description: 'Facebook page description' }),
    followersCount: z.number().optional().meta({ description: 'Followers count' }),
    categories: z.array(z.string()).optional().meta({ description: 'Page categories' }),
    profilePicture: z.string().optional().meta({ description: 'Profile picture URL' }),
    coverPhoto: z.string().optional().meta({ description: 'Cover photo URL' }),
    website: z.string().optional().meta({ description: 'Website URL' }),
}).meta({ ref: 'FacebookData' });

export type FacebookData = z.infer<typeof FacebookDataSchema>;

/**
 * Instagram Data schema
 */
export const InstagramDataSchema = z.object({
    username: z.string().optional().meta({ description: 'Instagram username' }),
    displayName: z.string().optional().meta({ description: 'Display name' }),
    bio: z.string().optional().meta({ description: 'Bio text' }),
    followersCount: z.number().optional().meta({ description: 'Followers count' }),
    postsCount: z.number().optional().meta({ description: 'Posts count' }),
    profilePicture: z.string().optional().meta({ description: 'Profile picture URL' }),
    isBusiness: z.boolean().optional().meta({ description: 'Is business account' }),
    externalUrl: z.string().optional().meta({ description: 'External URL' }),
}).meta({ ref: 'InstagramData' });

export type InstagramData = z.infer<typeof InstagramDataSchema>;

/**
 * TikTok Data schema
 */
export const TikTokDataSchema = z.object({
    username: z.string().optional().meta({ description: 'TikTok username' }),
    displayName: z.string().optional().meta({ description: 'Display name' }),
    bio: z.string().optional().meta({ description: 'Bio text' }),
    followersCount: z.number().optional().meta({ description: 'Followers count' }),
    videosCount: z.number().optional().meta({ description: 'Videos count' }),
    profilePicture: z.string().optional().meta({ description: 'Profile picture URL' }),
    isVerified: z.boolean().optional().meta({ description: 'Is verified' }),
    likesCount: z.number().optional().meta({ description: 'Likes count' }),
}).meta({ ref: 'TikTokData' });

export type TikTokData = z.infer<typeof TikTokDataSchema>;

/**
 * Scrape Result DTO schema
 */
export const ScrapeResultDtoSchema = z.object({
    success: z.boolean().meta({ description: 'Whether the operation was successful' }),
    attemptedPlatforms: z.array(z.string()).optional().meta({ description: 'Platforms attempted' }),
    successfulPlatforms: z.array(z.string()).optional().meta({ description: 'Platforms successful' }),
    data: SocialMediaDataSchema.optional().meta({ description: 'Scraped data' }),
    error: z.string().optional().meta({ description: 'Error message if operation failed' }),
}).meta({ ref: 'ScrapeResultDto' });

export type ScrapeResultDto = z.infer<typeof ScrapeResultDtoSchema>;
