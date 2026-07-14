import { z } from 'zod';
import { IndustrySchema, LLMProviderSchema, SkillLanguageSchema } from '../enums.schema.js';
import { SocialMediaUrlsSchema, ScrapeResultDtoSchema, BusinessEntitySchema } from '../businesses/business-entities.schema.js';
import { CreateApiKeyResponseSchema } from './api-keys.schema.js';

/**
 * Step result schema
 */
export const StepResultSchema = z.object({
    success: z.boolean(),
    skipped: z.boolean(),
    error: z.string().optional(),
}).meta({ ref: 'StepResult' });

/**
 * Onboarding Config request schema
 */
export const OnboardingConfigSchema = z.object({
    primaryIndustry: IndustrySchema.meta({ description: 'Primary industry type' }),
    skillsPrimaryLanguageCode: SkillLanguageSchema.meta({ description: 'Primary ISO 639-1 language code for the business skills' }),
    skillsSecondaryLanguageCodes: z.array(SkillLanguageSchema).optional().meta({ description: 'Additional ISO 639-1 language codes for skills (translations).' }),
    secondaryIndustries: z.array(IndustrySchema).optional().meta({ description: 'Secondary industry types' }),
    byokApiKey: z.string().optional().meta({ description: 'BYOK API key' }),
    byokProvider: LLMProviderSchema.meta({ description: 'BYOK provider' }),
    createDefaultApiKey: z.boolean().optional().meta({ description: 'Create default API key' }),
    telegramApiKeyForTelegramInboxBridge: z.string().optional().meta({ description: 'Telegram API key' }),
    socialMediaUrls: SocialMediaUrlsSchema.optional().meta({ description: 'Social media URLs' }),
}).meta({ ref: 'OnboardingConfig' });

/**
 * Onboarding Result response schema
 */
export const OnboardingResultSchema = z.object({
    byokResult: StepResultSchema,
    businessEntityResult: StepResultSchema.extend({
        data: BusinessEntitySchema.optional(),
    }),
    skillsResult: StepResultSchema,
    socialMediaResult: StepResultSchema.extend({
        data: ScrapeResultDtoSchema.optional(),
    }),
    apiKeyResult: StepResultSchema.extend({
        data: CreateApiKeyResponseSchema.optional(),
    }),
    botResult: StepResultSchema,
}).meta({ ref: 'OnboardingResult' });

export type OnboardingConfig = z.infer<typeof OnboardingConfigSchema>;
export type OnboardingResult = z.infer<typeof OnboardingResultSchema>;
export type StepResult = z.infer<typeof StepResultSchema>;
