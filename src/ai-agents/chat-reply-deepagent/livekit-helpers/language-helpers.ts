import { VoiceLanguage } from '../../../schemas/enums.schema.js';
import { getLanguageConfig } from '../../../config/language.config.js';

/**
 * Get the appropriate VoiceLanguage enum value from a string
 */
export function parseVoiceLanguage(language: string): VoiceLanguage {
  switch (language.toLowerCase()) {
    case 'vi':
    case 'vietnamese':
      return VoiceLanguage.VIETNAMESE;
    case 'en':
    case 'english':
    default:
      return VoiceLanguage.ENGLISH;
  }
}

/**
 * Get language configuration for LiveKit models
 */
export function getVoiceLanguageConfig(language: VoiceLanguage) {
  return getLanguageConfig(language);
}

/**
 * Validate if a language string is supported
 */
export function isSupportedLanguage(language: string): boolean {
  return Object.values(VoiceLanguage).includes(language as VoiceLanguage);
}

/**
 * Get all supported languages
 */
export function getSupportedLanguages(): VoiceLanguage[] {
  return Object.values(VoiceLanguage);
}

/**
 * Get display name for a language
 */
export function getLanguageDisplayName(language: VoiceLanguage): string {
  switch (language) {
    case VoiceLanguage.VIETNAMESE:
      return 'Vietnamese';
    case VoiceLanguage.ENGLISH:
    default:
      return 'English';
  }
}
