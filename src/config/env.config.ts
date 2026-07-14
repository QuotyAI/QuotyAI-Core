/**
 * Environment configuration abstraction layer
 * Works across different runtimes: Bun, Node.js, Cloudflare Workers
 */

// Type-safe environment variable accessor
type EnvValue = string | undefined;

/**
 * Get environment variable with type safety
 * Works with Bun, Node.js, and Cloudflare Workers
 */
function getEnv(key: string): EnvValue {
    // Try Bun first
    if (typeof Bun !== 'undefined' && Bun.env) {
        return Bun.env[key];
    }
    
    // Fallback to Node.js process.env
    if (typeof process !== 'undefined' && process.env) {
        return process.env[key];
    }
    
    // Fallback to globalThis (Cloudflare Workers)
    if (typeof globalThis !== 'undefined') {
        return (globalThis as Record<string, unknown>)[key] as EnvValue;
    }
    
    return undefined;
}

/**
 * Get environment variable with default value
 */
export function env(key: string, defaultValue?: string): string {
    return getEnv(key) ?? defaultValue ?? '';
}

/**
 * Get environment variable as number
 */
export function envNumber(key: string, defaultValue?: number): number {
    const value = getEnv(key);
    if (value === undefined || value === '') {
        return defaultValue ?? 0;
    }
    const parsed = Number(value);
    return isNaN(parsed) ? (defaultValue ?? 0) : parsed;
}

/**
 * Get environment variable as boolean
 */
export function envBool(key: string, defaultValue?: boolean): boolean {
    const value = getEnv(key);
    if (value === undefined || value === '') {
        return defaultValue ?? false;
    }
    return value.toLowerCase() === 'true' || value === '1';
}

/**
 * Check if environment variable is set
 */
export function hasEnv(key: string): boolean {
    const value = getEnv(key);
    return value !== undefined && value !== '';
}

/**
 * Get all environment variables as an object
 * Useful for passing to services that expect an object
 */
export function getAllEnv(): Record<string, string | undefined> {
    if (typeof Bun !== 'undefined' && Bun.env) {
        return { ...Bun.env };
    }
    
    if (typeof process !== 'undefined' && process.env) {
        return { ...process.env };
    }
    
    return {};
}

/**
 * LLM Credentials Key Encryption Key (KEK)
 * 64-character hex string representing 32 random bytes.
 * Used as the master key for wrapping per-tenant Data Encryption Keys (DEKs).
 * Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
 */
export function llmCredentialsKek(): string  {
  const raw = env('TENANTS_CREDENTIALS_KEK');
  if (!raw) {
    throw new Error(
      'TENANTS_CREDENTIALS_KEK environment variable is required. ' +
      'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
    );
  }
  if (!/^[0-9a-f]{64}$/i.test(raw)) {
    throw new Error('TENANTS_CREDENTIALS_KEK must be a 64-character hex string (32 bytes)');
  }
  return raw;
};

export default {
    env,
    envNumber,
    envBool,
    hasEnv,
    getAllEnv,
    llmCredentialsKek,
};

/**
 * LLM Observability configuration
 */
export const llmObservabilityConfig = {
    /** Enable/disable LLM observability */
    enabled: envBool('LLM_OBSERVABILITY_ENABLED', true),
    
    /** Data retention in days */
    retentionDays: envNumber('LLM_OBSERVABILITY_RETENTION_DAYS', 90),
    
    /** Maximum prompt length to store (characters) */
    maxPromptLength: envNumber('LLM_OBSERVABILITY_MAX_PROMPT_LENGTH', 10000),
    
    /** Maximum response length to store (characters) */
    maxResponseLength: envNumber('LLM_OBSERVABILITY_MAX_RESPONSE_LENGTH', 10000),
    
    /** Include raw LLM response */
    includeRawResponse: envBool('LLM_OBSERVABILITY_INCLUDE_RAW_RESPONSE', false),
};
