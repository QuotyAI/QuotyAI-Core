import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { llmCredentialsKek } from '../config/env.config.js';
import { getLogger } from '@logtape/logtape';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32;

export interface EncryptedPayload {
  iv: string;
  ciphertext: string;
  tag: string;
}

export class EncryptionService {
  private readonly logger = getLogger(EncryptionService.name);
  private kek: Buffer | null = null;

  constructor() {}

  private loadKek(): Buffer {
    if (!this.kek) {
      this.kek = Buffer.from(llmCredentialsKek(), 'hex');
    }
    return this.kek;
  }

  generateTenantDek(): Buffer {
    return randomBytes(KEY_LENGTH);
  }

  wrapDek(dek: Buffer): string {
    const payload = this.encrypt(dek, this.loadKek());
    return JSON.stringify(payload);
  }

  unwrapDek(wrappedDek: string): Buffer {
    const payload = this.parsePayload(wrappedDek);
    return this.decrypt(payload, this.loadKek());
  }

  encryptApiKey(plaintext: string, dek: Buffer): string {
    const payload = this.encrypt(Buffer.from(plaintext, 'utf-8'), dek);
    return JSON.stringify(payload);
  }

  decryptApiKey(encryptedBlob: string, dek: Buffer): string {
    try {
      const payload = this.parsePayload(encryptedBlob);
      return this.decrypt(payload, dek).toString('utf-8');
    } catch {
      this.logger.warn('Failed to decrypt apiKey blob, treating as legacy plaintext');
      return encryptedBlob;
    }
  }

  isEncrypted(value: string): boolean {
    try {
      const parsed = JSON.parse(value);
      return (
        typeof parsed === 'object' &&
        parsed !== null &&
        typeof parsed.iv === 'string' &&
        typeof parsed.ciphertext === 'string' &&
        typeof parsed.tag === 'string'
      );
    } catch {
      return false;
    }
  }

  maskApiKey(fullKey: string): string {
    if (fullKey.length <= 8) return '****';
    const last4 = fullKey.slice(-4);
    return `****${last4}`;
  }

  private encrypt(plaintext: Buffer, key: Buffer): EncryptedPayload {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      iv: iv.toString('hex'),
      ciphertext: encrypted.toString('hex'),
      tag: tag.toString('hex'),
    };
  }

  private decrypt(payload: EncryptedPayload, key: Buffer): Buffer {
    const decipher = createDecipheriv(
      ALGORITHM,
      key,
      Buffer.from(payload.iv, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(payload.tag, 'hex'));
    return Buffer.concat([
      decipher.update(Buffer.from(payload.ciphertext, 'hex')),
      decipher.final(),
    ]);
  }

  private parsePayload(json: string): EncryptedPayload {
    const parsed = JSON.parse(json);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof parsed.iv !== 'string' ||
      typeof parsed.ciphertext !== 'string' ||
      typeof parsed.tag !== 'string'
    ) {
      throw new Error('Invalid encrypted payload shape');
    }
    return parsed as EncryptedPayload;
  }
}
