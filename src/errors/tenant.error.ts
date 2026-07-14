export const TenantErrorCode = {
  TENANT_LIMIT_EXCEEDED: 'TENANT_LIMIT_EXCEEDED',
} as const;

export type TenantErrorCode = (typeof TenantErrorCode)[keyof typeof TenantErrorCode];

export class TenantError extends Error {
  public readonly code: TenantErrorCode;
  public readonly detail: string;

  constructor(code: TenantErrorCode, message: string, detail: string) {
    super(message);
    this.code = code;
    this.detail = detail;
    this.name = 'TenantError';
  }
}
