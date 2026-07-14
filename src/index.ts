/**
 * @quotyai/core — Public API surface
 *
 * Re-exports all business logic, schemas, models, and utilities
 * that are safe for open-source distribution.
 *
 * The HTTP/API layer (routes, middleware) is intentionally excluded.
 *
 * ─── Quick Start ──────────────────────────────────────────────────────────────
 *
 *   import { connectToDatabase, TenantService } from '@quotyai/core';
 *   import { container } from 'tsyringe';
 *   import { QuotyAIMongoDb } from '@quotyai/core';
 *
 *   const db = await connectToDatabase();
 *   container.registerInstance(QuotyAIMongoDb, db);
 *   const tenantService = container.resolve(TenantService);
 */

// ─── Config ──────────────────────────────────────────────────────────────────
export { connectToDatabase, closeDatabase, QuotyAIMongoDb } from './config/database.config.js';
export { env, envNumber, envBool, hasEnv, getAllEnv, llmObservabilityConfig } from './config/env.config.js';
export { isMultiTenancyEnabled as multiTenancyConfig, DEFAULT_TENANT_ID } from './config/multi-tenancy.config.js';

// ─── Auth ────────────────────────────────────────────────────────────────────
export type { AuthUser, AuthProvider, CreateUserOptions, CustomClaims, ApiKeyResponse } from './auth/auth-provider.interface.js';
export { AuthService } from './auth/auth.service.js';
export { FirebaseAuthProvider } from './auth/firebase-auth.provider.js';
export { ApiTokenAuthProvider } from './auth/api-token-auth.provider.js';

// ─── Broadcasting Interfaces ─────────────────────────────────────────────────
export type {
  IEventBroadcastingService,
  ISalesAssistantBuilderBroadcastingService,
  BroadcastMessage,
} from './services/broadcasting.interface.js';
export {
  NoopEventBroadcastingService,
  NoopSalesAssistantBuilderBroadcastingService,
  BroadcastOmnichannelUIEventType,
  BroadcastSalesAssistantBuilderEventType,
} from './services/broadcasting.interface.js';
export type {
  ConversationBroadcastOmnichannelUIEvent,
  TypingBroadcastOmnichannelUIEvent,
  BuildStartedBroadcastEvent,
  BuildCompletedBroadcastEvent,
  BuildFailedBroadcastEvent,
  BuildSavedBroadcastEvent,
  SchemaGenerationStartedBroadcastEvent,
  SchemaGenerationCompletedBroadcastEvent,
  SchemaReuseDecidedBroadcastEvent,
  OfferingsSchemaGeneratedBroadcastEvent,
  OrderSchemaGeneratedBroadcastEvent,
  PricingFormulaGeneratedBroadcastEvent,
  SchedulingFunctionGeneratedBroadcastEvent,
  OrderValidationGeneratedBroadcastEvent,
  BroadcastSalesAssistantBuilderEvent,
} from './services/broadcasting.interface.js';

// ─── Infrastructure Services ─────────────────────────────────────────────────
export { TenantService } from './services/tenant.service.js';
export { ApiKeyService } from './services/api-key.service.js';
export { DialogsService } from './services/dialogs.service.js';
export { LlmConfigService } from './services/llm-config.service.js';
export { DynamicRunnerService } from './services/dynamic-runner.service.js';
export { VectorEmbeddingService } from './services/vector-embedding.service.js';
export { GoogleCalendarService } from './services/google-calendar.service.js';
export { GcpStorageService } from './services/gcp-storage.service.js';
export { I18nService } from './services/i18n.service.js';
export { RateLimiterService } from './services/rate-limiter.service.js';
export { VoiceTranscriptService } from './services/voice-transcript.service.js';
export { OnboardingService } from './services/onboarding/onboarding.service.js';
export { CrossTenantAnalyticalEventService } from './services/cross-tenant-analytical-event.service.js';
export { CrossTenantAnalyticalEventNotificationService } from './services/cross-tenant-analytical-event-notification.service.js';

// ─── Business Entity Services ────────────────────────────────────────────────
export { BusinessesService } from './services/businesses/businesses.service.js';
export { BusinessEntityReceiptsService } from './services/businesses/business-entity-receipts.service.js';
export { BusinessEntityAttachmentsService } from './services/businesses/business-entity-attachments.service.js';
export { SocialMediaScraperService } from './services/businesses/social-media-scraper.service.js';

// ─── Assistant Services ──────────────────────────────────────────────────────
export { SalesAssistantPlaygroundService } from './services/assistants/sales-assistant-playground.service.js';
export { ManagementAssistantBuilderService, ManagementAssistantBuilderService as ManagementAssistantBuilder } from './services/assistants/management-assistant.builder.js';
export { ManagementBusinessAssistantChatbot, ManagementBusinessAssistantChatbot as ManagementAssistantChatbot } from './services/assistants/management-assistant.chatbot.js';
export { UnifiedSalesAssistantChatbotService } from './services/assistants/unified-sales-assistant-chatbot.service.js';
export { SalesAssistantConversationStateService } from './services/assistants/sales-assistant-conversation-state.service.js';
export { SilentSuggestionService } from './services/assistants/unified-sales-assistant-chatbot-helpers/silent-suggestion.service.js';

// ─── Skill Services ─────────────────────────────────────────────────────────
export { SalesAssistantSkillScaffoldService } from './services/assistants/sales-assistant-skill-scaffold.service.js';

// ─── Observability Services ──────────────────────────────────────────────────
export { LangchainObservabilityService } from './services/observability/langchain-observability.service.js';
export { SalesAssistantPipelineRunRecorderService } from './services/observability/sales-assistant-pipeline-run-recorder.service.js';

// ─── Sales Assistant Skill Builder Deep Agent ────────────────────────────────
export { buildSalesAssistantSkillBuilderDeepAgent } from './ai-agents/sales-assistant-skill-builder/sales-assistant-skill-builder-deep-agent.js';
export type { SalesAssistantSkillBuilderBuildAgentParams } from './ai-agents/sales-assistant-skill-builder/sales-assistant-skill-builder-deep-agent.js';
export { SalesAssistantSkillBuilderIntentClassifier } from './ai-agents/sales-assistant-skill-builder/sales-assistant-skill-builder-intent-classifier.js';
export type { SalesAssistantSkillBuilderIntentClassification } from './schemas/enums.schema.js';
export { SalesAssistantSkillBuilderSkillFileBackend } from './ai-agents/sales-assistant-skill-builder/sales-assistant-skill-builder-skill-file-backend.js';
export { buildDeleteSalesAssistantSkillFileTool } from './ai-agents/sales-assistant-skill-builder/subagent-tools/delete-sales-assistant-skill-file-tool.js';
export {
  SkillNodeLoader,
  SkillNodeLoaderSchema,
  LOCKED_SKILL_NAMES,
  SalesAssistantLockedSkillResource,
  SalesAssistantLockedSkillResourceSchema,
  SALES_ASSISTANT_LOCKED_SKILL_CONFIGURATIONS,
} from './schemas/enums.schema.js';
export type { SalesAssistantLockedSkillConfiguration } from './schemas/enums.schema.js';
export { buildSalesAssistantCodeGenerationSubagents } from './ai-agents/sales-assistant-skill-builder/subagent-tools/sales-assistant-code-generation-subagents.js';

export { SalesAssistantSkillBuilderLangChainProtocolService } from './services/assistants/sales-assistant-skill-builder-langchain-protocol.service.js';
export type {
  SalesAssistantSkillBuilderDeepAgentThreadConfig,
  SalesAssistantSkillBuilderDecision,
  SalesAssistantSkillBuilderInterrupt,
  SalesAssistantSkillBuilderInterruptAction,
  EditedAction,
  StreamChunk,
  StreamTuple,
  ThreadTurnItem,
  ThreadListItem,
  ThreadHistoryItem,
  GetThreadStateResult,
  ThreadStatus,
  BackendConfig,
  ExtractedUserMessage,
  InterruptResponseEntry,
  ProtocolContext,
  EventSinkEntry,
  EventSinkFilter,
} from './services/assistants/sales-assistant-skill-builder-langchain-protocol.service.js';

export { MongoFileStoreBackend } from './storage/codebase/mongo-file-store-backend.service.js';
export { BusinessCodeBaseStorageService } from './storage/codebase/business-code-base-ide.service.js';
export { SkillMetadataService } from './storage/codebase/skill-metadata.service.js';
export type { FileStoreBackend, PutBytes } from './storage/codebase/file-store-backend.interface.js';
export { SalesAssistantSkillsService } from './services/assistants/sales-assistant-skills.service.js';

// ─── Omnichannel Services ────────────────────────────────────────────────────
export { ChatwootInboxBridgeService } from './services/omnichannel/chatwoot/chatwoot-inbox-bridge.service.js';
export { ExternalChatwootService } from './services/omnichannel/chatwoot/external-chatwoot.service.js';
export { ChatwootConversationsService } from './services/omnichannel/chatwoot/chatwoot-conversations.service.js';
export { ChatwootMessageService } from './services/omnichannel/chatwoot/chatwoot-message.service.js';
export { ChatwootOperationsService } from './services/omnichannel/chatwoot/chatwoot-operations.service.js';
export { ChatwootAttachmentsService } from './services/omnichannel/chatwoot/chatwoot-attachments.service.js';
export { ChatwootWebhookProcessorService } from './services/omnichannel/chatwoot/chatwoot-webhook-processor.service.js';
export { UnifiedNativeInboxConversationService } from './services/omnichannel/unified-native-inbox-conversation.service.js';
export { FacebookChannelLifecycleService } from './services/omnichannel/facebook/facebook-channel-lifecycle.service.js';
export { FacebookConversationWorkflowService } from './services/omnichannel/facebook/facebook-conversation-workflow.service.js';
export { FacebookSdkService } from './services/omnichannel/facebook/facebook-sdk.service.js';
export { FacebookWebhookReceiverService } from './services/omnichannel/facebook/facebook-webhook-receiver.service.js';
export { TelegramChannelLifecycleService } from './services/omnichannel/telegram/telegram-channel-lifecycle.service.js';
export { TelegramConversationWorkflowService } from './services/omnichannel/telegram/telegram-conversation-workflow.service.js';
export { TelegramSdkService } from './services/omnichannel/telegram/telegram-sdk.service.js';
export { TelegramWebhookReceiverService } from './services/omnichannel/telegram/telegram-webhook-receiver.service.js';
export { LivekitService } from './services/omnichannel/voice-livekit/livekit.service.js';
export { default as LivekitAgentFactoryService } from './services/omnichannel/voice-livekit/livekit-agent-factory.service.js';
export { LivekitAgentServerService } from './services/omnichannel/voice-livekit/livekit-agent-server.service.js';

// ─── Schemas ─────────────────────────────────────────────────────────────────
// Import schemas directly: import { X } from '@quotyai/core/schemas'
// Or from the barrel: import { X } from '@quotyai/core/schemas/index.js'

// ─── Enums (re-exported from schemas for direct import from '@quotyai/core') ──
export { DeepAgentRunMode, LLMAgentId, LLMProcessType, AgentResponseStatus, AgentFactSessionStatus, BusinessCodeBaseGenerationState, BusinessCodeBaseEnvironmentEventAction } from './schemas/enums.schema.js';

// ─── Collections ─────────────────────────────────────────────────────────────
export * from './collections/index.js';

// ─── Storage Classes ─────────────────────────────────────────────────────────
export { ConversationStorage } from './storage/omnichannel/conversation-storage.js';
export { ChatwootStorage } from './storage/omnichannel/chatwoot-storage.js';
export { AssistantStorage } from './storage/assistants/assistant-storage.js';
export { ManagementAssistantStorage } from './storage/assistants/management-assistant-storage.js';
export { BusinessStorage } from './storage/businesses/business-storage.js';
export { TenantStorage } from './storage/tenant-storage.js';
export { ApiKeyStorage } from './storage/api-key-storage.js';
export { LlmConfigStorage } from './storage/llm-config-storage.js';
export { AnalyticsStorage } from './storage/analytics-storage.js';
export { DialogsStorage } from './storage/dialogs-storage.js';
export { ObservabilityStorage } from './storage/observability-storage.js';
export { LangChainRunsStorage } from './storage/langchain-runs.storage.js';
export { TraceSessionsStorage } from './storage/trace-sessions.storage.js';
export { VoiceStorage } from './storage/voice-storage.js';
export { DlqStorage } from './storage/dlq-storage.js';
export { ChangeStreamWatcher } from './storage/streaming/change-stream-watcher.js';

// ─── Event Bus ───────────────────────────────────────────────────────────────
export { eventBus } from './services/event-bus.js';
export type { CoreEvents } from './services/event-bus.js';


// ─── Errors ──────────────────────────────────────────────────────────────────
export { LlmConfigError, LlmConfigErrorCode } from './errors/llm-config.error.js';
export { TenantError, TenantErrorCode } from './errors/tenant.error.js';

// ─── Handbooks ───────────────────────────────────────────────────────────────
export { CountriesDefaultValuesService } from './handbooks/countries-default-values.handbook.js';
