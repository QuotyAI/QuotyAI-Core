import { getLogger } from '@logtape/logtape';

const logger = getLogger(['services', 'assistants', 'error-classifier']);

export type ErrorType =
  | 'PROVIDER_ERROR'
  | 'AUTH_ERROR'
  | 'TIMEOUT_ERROR'
  | 'VALIDATION_ERROR'
  | 'RUNTIME_ERROR'
  | 'UNKNOWN_ERROR';

export interface ClassifiedError {
  type: ErrorType;
  code?: string;
  message: string;
}

export function toErrorMessage(err: unknown, fallback = 'Unknown error'): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return fallback;
}

interface ProviderMatcher {
  name: string;
  patterns: string[];
}

const PROVIDERS: ProviderMatcher[] = [
  { name: 'GoogleGenerativeAI', patterns: ['GoogleGenerativeAI Error', 'generativelanguage.googleapis.com', 'google-genai'] },
  { name: 'OpenAI',             patterns: ['OpenAI Error', 'api.openai.com', 'openai'] },
  { name: 'Anthropic',          patterns: ['Anthropic Error', 'api.anthropic.com', 'anthropic'] },
  { name: 'Azure',              patterns: ['Azure OpenAI', 'openai.azure.com', 'azure'] },
  { name: 'Ollama',             patterns: ['Ollama', 'ollama'] },
  { name: 'Groq',               patterns: ['Groq', 'groq'] },
  { name: 'Together',           patterns: ['Together AI', 'together'] },
  { name: 'Mistral',            patterns: ['Mistral', 'mistral'] },
  { name: 'DeepSeek',           patterns: ['DeepSeek', 'deepseek'] },
];

export function classifyError(err: unknown): ClassifiedError {
  const message = toErrorMessage(err);

  if (err instanceof DOMException) {
    if (err.name === 'TimeoutError') {
      return { type: 'TIMEOUT_ERROR', message: 'Agent invocation timed out.' };
    }
    if (err.name === 'AbortError') {
      return { type: 'TIMEOUT_ERROR', message: 'Agent invocation was cancelled.' };
    }
  }

  const matchedProvider = PROVIDERS.find((p) => p.patterns.some((pt) => message.includes(pt)));
  if (matchedProvider) {
    let code: string | undefined;

    if (/404|is not found|not supported|not available|does not exist/i.test(message)) {
      code = 'model_not_found';
    } else if (/401|Unauthorized|API key|invalid key|auth/i.test(message)) {
      code = 'auth_error';
    } else if (/429|rate limit|quota|too many requests/i.test(message)) {
      code = 'rate_limited';
    } else if (/500|502|503|service unavailable|temporarily unavailable|server error/i.test(message)) {
      code = 'provider_unavailable';
    } else if (/402|insufficient|quota|billing/i.test(message)) {
      code = 'quota_exceeded';
    } else if (/deadline exceeded|timeout/i.test(message)) {
      code = 'timeout';
    }

    return { type: 'PROVIDER_ERROR', code, message };
  }

  if (/401|403|Unauthorized|Forbidden|not authenticated|access denied/i.test(message)) {
    return { type: 'AUTH_ERROR', message };
  }

  if (/timed?out|deadline exceeded|cancelled/i.test(message)) {
    return { type: 'TIMEOUT_ERROR', message };
  }

  if (/\bvalidation\b|invalid|required|must be/i.test(message)) {
    return { type: 'VALIDATION_ERROR', message };
  }

  if (/MongoDB|healthcheck|database/i.test(message)) {
    return { type: 'RUNTIME_ERROR', code: 'db_error', message };
  }

  return { type: 'RUNTIME_ERROR', message };
}

export function formatClassifiedError(err: unknown): string {
  const classified = classifyError(err);
  const prefix = classified.code
    ? `[${classified.type}:${classified.code}] `
    : `[${classified.type}] `;
  const result = prefix + classified.message;

  logger.debug('Classified error: {result}', { result, type: classified.type, code: classified.code });

  return result;
}
