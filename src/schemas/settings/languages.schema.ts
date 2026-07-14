import { z } from 'zod';
import { SkillLanguageSchema } from '../enums.schema.js';

/**
 * QuotyAI Available Language — same values as FactFilesLanguage (en, vi, ru).
 */
export const QuotyAIAvailableLanguage = { en: 'en', vi: 'vi', ru: 'ru' } as const;

/**
 * QuotyAI Available Languages Response schema
 */
export const QuotyAIAvailableLanguagesResponseSchema = z.object({
    languages: z.array(SkillLanguageSchema).meta({ description: 'Available languages' }),
}).meta({ ref: 'QuotyAIAvailableLanguagesResponse' });
