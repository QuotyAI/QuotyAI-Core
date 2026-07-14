import { VoiceLanguage } from '../schemas/enums.schema.js';

/**
 * Language-specific model configuration
 */
export interface LanguageModelConfig {
  /** Speech-to-text model configuration */
  stt: {
    model: string;
    language?: string;
  };

  /** Text-to-speech model configuration */
  tts: {
    model: string;
    voice?: string;
    language?: string;
  };

  /** Language model configuration */
  llm: {
    model: string;
  };
}

/**
 * Language configurations for different supported languages
 */
export const LANGUAGE_CONFIGS: Record<VoiceLanguage, LanguageModelConfig> = {
  [VoiceLanguage.ENGLISH]: {
    stt: {
      model: 'assemblyai/universal-streaming',
      language: 'en',
    },
    tts: {
      model: 'cartesia/sonic-3',
      voice: '9626c31c-bec5-4cca-baa8-f8ba9e84c8bc', // Default English voice
    },
    llm: {
      model: 'openai/gpt-4o-mini',
    },
  },
  [VoiceLanguage.VIETNAMESE]: {
    // stt: {
    //   model: 'assemblyai/universal-streaming',
    //   language: 'vi',
    // },
    stt: {
      model: 'cartesia/ink-whisper',
      language: 'vi',
    },
    tts: {
      model: 'cartesia/sonic-3',
      language: 'vi',
      voice: '9626c31c-bec5-4cca-baa8-f8ba9e84c8bc', // Default Vietnamese voice
    },
    llm: {
      model: 'openai/gpt-4o-mini',
    },
  },
};

/**
 * Get language configuration for a specific language
 * @param language - The voice language
 * @returns Language-specific model configuration
 */
export function getLanguageConfig(language: VoiceLanguage): LanguageModelConfig {
  const config = LANGUAGE_CONFIGS[language];
  if (!config) {
    throw new Error(`Unsupported language: ${language}`);
  }
  return config;
}

/**
 * Get default language (English)
 */
export function getDefaultLanguage(): VoiceLanguage {
  return VoiceLanguage.ENGLISH;
}

/**
 * Check if a language is supported
 * @param language - The language to check
 * @returns True if the language is supported
 */
export function isLanguageSupported(language: string): language is VoiceLanguage {
  return Object.values(VoiceLanguage).includes(language as VoiceLanguage);
}
