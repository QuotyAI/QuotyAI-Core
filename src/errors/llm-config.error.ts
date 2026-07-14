import { injectable } from 'tsyringe';
export const LlmConfigErrorCode = {
  LLM_CONFIG_OVERRIDE_NOT_FOUND: 'LLM_CONFIG_OVERRIDE_NOT_FOUND',
} as const;

export type LlmConfigErrorCode = (typeof LlmConfigErrorCode)[keyof typeof LlmConfigErrorCode];

@injectable()
export class LlmConfigError extends Error {
  public readonly code: LlmConfigErrorCode;

  constructor(code: LlmConfigErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'LlmConfigError';
  }
}
