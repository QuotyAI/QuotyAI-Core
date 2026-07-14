import * as fs from 'fs/promises';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { getLogger } from '@logtape/logtape';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const i18nPath = path.join(__dirname, '../../i18n');

const logger = getLogger('i18n-service');

interface TranslateOptions {
  lang?: string;
  args?: Record<string, any>;
}

interface I18nTranslations {
  [key: string]: any;
}

export class I18nService {
  private translations: Map<string, I18nTranslations> = new Map();
  private fallbackLanguage = 'en';
  private initialized = false;

  async initialize(): Promise<void> {
    if (this.initialized) return;

    try {
      // Load English translations
      const enPath = path.join(i18nPath, 'en/assistant.json');
      const enContent = await fs.readFile(enPath, 'utf-8');
      this.translations.set('en', JSON.parse(enContent));

      // Load Vietnamese translations
      const viPath = path.join(i18nPath, 'vi/assistant.json');
      const viContent = await fs.readFile(viPath, 'utf-8');
      this.translations.set('vi', JSON.parse(viContent));

      this.initialized = true;
      logger.info('I18nService initialized successfully');
    } catch (error) {
      logger.error(`Failed to initialize I18nService: ${error}`);
      // Initialize with empty translations to prevent crashes
      this.translations.set('en', {});
      this.translations.set('vi', {});
      this.initialized = true;
    }
  }

  t(key: string, options?: TranslateOptions): string {
    const lang = options?.lang || this.fallbackLanguage;
    const args = options?.args || {};

    let translation = this.getTranslation(key, lang);

    // If translation not found, try fallback language
    if (translation === undefined && lang !== this.fallbackLanguage) {
      translation = this.getTranslation(key, this.fallbackLanguage);
    }

    // If still not found, return the key
    if (translation === undefined) {
      return key;
    }

    // Handle interpolation
    if (typeof translation === 'string') {
      return this.interpolate(translation, args);
    }

    return translation;
  }

  private getTranslation(key: string, lang: string): string | undefined {
    const translations = this.translations.get(lang);
    if (!translations) return undefined;

    const keys = key.split('.');
    let result: any = translations;

    for (const k of keys) {
      if (result && typeof result === 'object' && k in result) {
        result = result[k];
      } else {
        return undefined;
      }
    }

    return typeof result === 'string' ? result : undefined;
  }

  private interpolate(template: string, args: Record<string, any>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return args[key] !== undefined ? String(args[key]) : match;
    });
  }
}
