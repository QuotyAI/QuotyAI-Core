// Schema barrel — all schemas re-exported via wildcard.
// Where names clash across files, we use explicit named exports.

export * from './enums.schema.js';
export * from './common.schema.js';
export * from './error.schema.js';
export * from './auth.schema.js';
export * from './cross-tenant-analytical-events.schema.js';
export * from './llm-observability.schema.js';
export * from './langchain-runs.schema.js';
export * from './rate-limiter.schema.js';
export * from './webhook-processor.schema.js';
export * from './file-validation.js';

export * from './auth/current-user.schema.js';

export * from './assistants/sales-assistants.schema.js';
// pipeline-run: PhaseStatus, PipelineRunStatus clash with enums — use explicit exports
export {
  PhaseStatusSchema,
  SalesAssistantPipelineRunSchema,
  SalesAssistantPipelineRunPhasesSchema,
  SalesAssistantPipelineRunPhasesResponseSchema,
  GetSalesAssistantPipelineRunsByConversationResponseSchema,
  GetSalesAssistantPipelineRunsByAssistantResponseSchema,
  GetSalesAssistantPipelineRunsByBusinessEntityResponseSchema,
  GetSalesAssistantPipelineRunByIdResponseSchema,
  DeleteSalesAssistantPipelineRunResponseSchema,
  DeleteSalesAssistantPipelineRunsByConversationResponseSchema,
  SalesAssistantPipelineRunStatsSchema,
  GetSalesAssistantPipelineRunStatsResponseSchema,
} from './assistants/sales-assistant-pipeline-run.schema.js';
export type {
  PhaseStatus as PhaseStatusType,
  SalesAssistantPipelineRun,
  SalesAssistantPipelineRunPhases,
} from './assistants/sales-assistant-pipeline-run.schema.js';

export * from './assistants/sales-assistant-pipeline-steps.schema.js';
export * from './assistants/sales-assistant-playground.schema.js';
export * from './assistants/langchain-agent-protocol.schema.js';

export * from './business-code-base/generations.schema.js';
export * from './business-code-base/files.schema.js';
export * from './business-code-base/environments.schema.js';

// management-assistants: explicit exports avoid clash with business-entities' BusinessEntityManagementConfigSchema
export {
  BusinessEntityManagementConfigSchema,
  NotificationReceiverSettingsSchema,
  ManagementBusinessAssistantSchema,
  UpdateManagementBusinessAssistantNameSchema,
  BuildManagementBusinessAssistantSchema,
  UpdateManagementBusinessAssistantConfigSchema,
  UpdateManagementAssistantIsActiveSchema,
} from './assistants/management-assistants.schema.js';
export type {
  BusinessEntityManagementConfig,
  NotificationReceiverSettings,
  ManagementBusinessAssistant,
  UpdateManagementBusinessAssistantName,
  BuildManagementBusinessAssistant,
} from './assistants/management-assistants.schema.js';

export * from './businesses/business-entities.schema.js';
export * from './businesses/business-entity-attachments.schema.js';
// business-data-export-import: ImportDataType clashes with enums — use explicit exports
export {
  ExportBusinessDataSchema,
  ImportBusinessDataSchema,
  ApplyImportSchema,
  MigrateBusinessDataSchema,
  ApplyMigrationSchema,
  ApplyResultSchema,
  ImportResultSchema,
  MigrationResultSchema,
} from './businesses/business-data-export-import.schema.js';
export type {
  ExportBusinessData,
  ImportBusinessData,
  ApplyImport,
  MigrateBusinessData,
  ApplyMigration,
  ApplyResult,
  ImportResult,
  MigrationResult,
  ParsedFact,
  ParsedInstruction,
  ParsedConfig,
} from './businesses/business-data-export-import.schema.js';
export * from './businesses/dialogs.schema.js';
export * from './businesses/ocr.schema.js';
export * from './businesses/receipt.schema.js';
export * from './businesses/social-media.schema.js';

export * from './omnichannel/native-inbox-common.schema.js';
export * from './omnichannel/telegram.schema.js';
export * from './omnichannel/facebook.schema.js';
// chatwoot: InboxBridgeType/ConnectionStatus clash with enums — use explicit exports
export {
  MarkConversationReviewedSchema,
  GetReviewedConversationsQuerySchema,
  GetConversationsQuerySchema,
  ChatwootConversationSchema,
  ChatwootMessageSchema,
  StringOrNumberIdSchema,
  ConnectionStatusSchema,
  CreateExternalChatwootInboxBridgeSchema,
  ConnectExternalChatwootInboxBridgeSchema,
  ExternalChatwootInboxBridgeSchema,
  UpdateExternalChatwootInboxBridgeSchema,
  CreateExternalChatwootAccountSchema,
  ExternalChatwootAccountSchema,
  UpdateExternalChatwootAccountSchema,
  ChatwootInboxSchema,
  ChatwootAgentBotSchema,
  InboxAgentBotInfoSchema,
  ReassignChatwootInboxBridgeSchema,
  ReconnectExternalInboxBridgeSchema,
  GeneratedIdSchema,
  BaseInboxBridgeSchema,
} from './omnichannel/chatwoot.schema.js';
export type {
  MarkConversationReviewed,
  GetReviewedConversationsQuery,
  GetConversationsQuery,
  ChatwootConversation,
  ChatwootMessage,
  StringOrNumberId,
  ConnectionStatus,
  CreateExternalChatwootInboxBridge,
  ConnectExternalChatwootInboxBridge,
  ExternalChatwootInboxBridge,
  UpdateExternalChatwootInboxBridge,
  CreateExternalChatwootAccount,
  ExternalChatwootAccount,
  UpdateExternalChatwootAccount,
  ChatwootInbox,
  ChatwootAgentBot,
  ReassignChatwootInboxBridge,
  ReconnectExternalInboxBridge,
  BaseInboxBridge,
  InboxAgentBotInfo,
  GeneratedId,
} from './omnichannel/chatwoot.schema.js';
export * from './omnichannel/voice-native-inbox.schema.js';
export * from './omnichannel/silent-suggestion.schema.js';
export * from './omnichannel/google-calendar.schema.js';

export * from './settings/api-keys.schema.js';
export * from './settings/llm-config.schema.js';
export * from './settings/onboarding.schema.js';
export * from './settings/languages.schema.js';

// tenants: TenantUserSchema, TenantUser avoid name clash — use wildcard for the rest
export {
    TenantSchema,
    TenantUserSchema,
    CreateTenantSchema,
    UpdateTenantNameSchema,
    UpdateTenantDescriptionSchema,
    UpdateTenantCountryCodeSchema,
    UpdateTenantTeamLanguageCodeSchema,
    UpdateSelectedTenantSchema,
    AssignUserToTenantSchema,
} from './settings/tenants.schema.js';
export type {
    Tenant,
    TenantUser,
    CreateTenant,
    UpdateTenantName,
    UpdateTenantDescription,
    UpdateTenantCountryCode,
    UpdateTenantTeamLanguageCode,
    UpdateSelectedTenant,
    AssignUserToTenant,
} from './settings/tenants.schema.js';
