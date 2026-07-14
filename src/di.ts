import { DependencyContainer } from 'tsyringe';
import { QuotyAIMongoDb } from './config/database.config.js';

// ─── Config ──────────────────────────────────────────────────────────────────
import { EncryptionService } from './services/encryption.service.js';
import { LlmConfigService } from './services/llm-config.service.js';
import { I18nService } from './services/i18n.service.js';
import { DynamicRunnerService } from './services/dynamic-runner.service.js';
import { GcpStorageService } from './services/gcp-storage.service.js';
import { RateLimiterService } from './services/rate-limiter.service.js';
import { VectorEmbeddingService } from './services/vector-embedding.service.js';

// ─── Auth ────────────────────────────────────────────────────────────────────
import { FirebaseAuthProvider } from './auth/firebase-auth.provider.js';
import { ApiTokenAuthProvider } from './auth/api-token-auth.provider.js';
import { AuthService } from './auth/auth.service.js';

// ─── Broadcasting ────────────────────────────────────────────────────────────
// Broadcasting interfaces removed - services now use eventBus directly

// ─── Storage ─────────────────────────────────────────────────────────────────
import { ConversationStorage } from './storage/omnichannel/conversation-storage.js';
import { AssistantStorage } from './storage/assistants/assistant-storage.js';
import { BusinessStorage } from './storage/businesses/business-storage.js';
import { TenantStorage } from './storage/tenant-storage.js';
import { ApiKeyStorage } from './storage/api-key-storage.js';
import { LlmConfigStorage } from './storage/llm-config-storage.js';
import { AnalyticsStorage } from './storage/analytics-storage.js';
import { DialogsStorage } from './storage/dialogs-storage.js';
import { ChangeStreamWatcher } from './storage/streaming/change-stream-watcher.js';
import { VoiceStorage } from './storage/voice-storage.js';
import { ChatwootStorage } from './storage/omnichannel/chatwoot-storage.js';
import { ManagementAssistantStorage } from './storage/assistants/management-assistant-storage.js';
import { ObservabilityStorage } from './storage/observability-storage.js';
import { DlqStorage } from './storage/dlq-storage.js';

// ─── Core Services ───────────────────────────────────────────────────────────
import { TenantService } from './services/tenant.service.js';
import { ApiKeyService } from './services/api-key.service.js';
import { CrossTenantAnalyticalEventService } from './services/cross-tenant-analytical-event.service.js';
import { CrossTenantAnalyticalEventNotificationService } from './services/cross-tenant-analytical-event-notification.service.js';
import { DialogsService } from './services/dialogs.service.js';
import { VoiceTranscriptService } from './services/voice-transcript.service.js';
import { GoogleCalendarService } from './services/google-calendar.service.js';

// ─── Business Services ───────────────────────────────────────────────────────
import { BusinessesService } from './services/businesses/businesses.service.js';
import { BusinessEntityReceiptsService } from './services/businesses/business-entity-receipts.service.js';
import { BusinessEntityAttachmentsService } from './services/businesses/business-entity-attachments.service.js';
import { SocialMediaScraperService } from './services/businesses/social-media-scraper.service.js';

// ─── Assistant Services ──────────────────────────────────────────────────────

import { SalesAssistantPlaygroundService } from './services/assistants/sales-assistant-playground.service.js';
import { ManagementAssistantBuilderService } from './services/assistants/management-assistant.builder.js';
import { ManagementBusinessAssistantChatbot } from './services/assistants/management-assistant.chatbot.js';
import { UnifiedSalesAssistantChatbotService } from './services/assistants/unified-sales-assistant-chatbot.service.js';
import { SalesAssistantConversationStateService } from './services/assistants/sales-assistant-conversation-state.service.js';
import { SilentSuggestionService } from './services/assistants/unified-sales-assistant-chatbot-helpers/silent-suggestion.service.js';
import { SalesAssistantSkillScaffoldService } from './services/assistants/sales-assistant-skill-scaffold.service.js';
import { SalesAssistantSkillsService } from './services/assistants/sales-assistant-skills.service.js';
import { SalesAssistantSkillBuilderLangChainProtocolService } from './services/assistants/sales-assistant-skill-builder-langchain-protocol.service.js';
import { MongoFileStoreBackend } from './storage/codebase/mongo-file-store-backend.service.js';
import { BusinessCodeBaseStorageService } from './storage/codebase/business-code-base-ide.service.js';
import { SkillMetadataService } from './storage/codebase/skill-metadata.service.js';

// ─── Adapters ────────────────────────────────────────────────────────────────
import { StatelessApiAdapter } from './services/assistants/inbox-adapters/stateless-api.adapter.js';
import { ChatwootChatAdapter } from './services/assistants/inbox-adapters/chatwoot-chat.adapter.js';
import { FacebookChatAdapter } from './services/assistants/inbox-adapters/facebook-chat.adapter.js';
import { TelegramChatAdapter } from './services/assistants/inbox-adapters/telegram-chat.adapter.js';
import { LivekitVoiceAdapter } from './services/assistants/inbox-adapters/livekit-voice.adapter.js';

// ─── Chatbot Helpers ─────────────────────────────────────────────────────────
import { AgentExecutionService } from './services/assistants/unified-sales-assistant-chatbot-helpers/agent-execution.service.js';
import { AttachmentSendingService } from './services/assistants/unified-sales-assistant-chatbot-helpers/attachment-sending.service.js';
import { ChatbotAdapterRegistryService } from './services/assistants/unified-sales-assistant-chatbot-helpers/chatbot-adapter-registry.service.js';
import { ChatbotPipelineSetupService } from './services/assistants/unified-sales-assistant-chatbot-helpers/chatbot-pipeline-setup.service.js';
import { DeterministicCallbackExecutorService } from './services/assistants/unified-sales-assistant-chatbot-helpers/deterministic-callback-executor.service.js';
import { DeterministicRouterExecutorService } from './services/assistants/unified-sales-assistant-chatbot-helpers/deterministic-router-executor.service.js';
import { OrderExtractionPhaseService } from './services/assistants/unified-sales-assistant-chatbot-helpers/order-extraction-phase.service.js';

// ─── Omnichannel ─────────────────────────────────────────────────────────────
import { UnifiedNativeInboxConversationService } from './services/omnichannel/unified-native-inbox-conversation.service.js';
import { AttachmentDescriptionFallbackService } from './services/omnichannel/shared/attachment-description-fallback.service.js';
import { OmnichannelMessageAttachmentsService } from './services/omnichannel/shared/omnichannel-message-attachments.service.js';
import { ConversationTaskQueueConfigService, ConversationTaskQueueService } from './services/omnichannel/shared/conversation-task-queue.service.js';
import { EventQueueConfigService, UnifiedEventQueueService } from './services/omnichannel/shared/event-queue.service.js';
import { IdempotencyService } from './services/omnichannel/shared/idempotency.service.js';
import { UnifiedDLQService } from './services/omnichannel/shared/dlq.service.js';
import { ChatwootAttachmentsService } from './services/omnichannel/chatwoot/chatwoot-attachments.service.js';
import { ChatwootConversationsService } from './services/omnichannel/chatwoot/chatwoot-conversations.service.js';
import { ChatwootInboxBridgeService } from './services/omnichannel/chatwoot/chatwoot-inbox-bridge.service.js';
import { ChatwootMessageService } from './services/omnichannel/chatwoot/chatwoot-message.service.js';
import { ChatwootOperationsService } from './services/omnichannel/chatwoot/chatwoot-operations.service.js';
import { ChatwootWebhookProcessorService } from './services/omnichannel/chatwoot/chatwoot-webhook-processor.service.js';
import { ExternalChatwootService } from './services/omnichannel/chatwoot/external-chatwoot.service.js';
import { FacebookChannelLifecycleService } from './services/omnichannel/facebook/facebook-channel-lifecycle.service.js';
import { FacebookConversationWorkflowService } from './services/omnichannel/facebook/facebook-conversation-workflow.service.js';
import { FacebookSdkService } from './services/omnichannel/facebook/facebook-sdk.service.js';
import { FacebookWebhookReceiverService } from './services/omnichannel/facebook/facebook-webhook-receiver.service.js';
import { TelegramChannelLifecycleService } from './services/omnichannel/telegram/telegram-channel-lifecycle.service.js';
import { TelegramConversationWorkflowService } from './services/omnichannel/telegram/telegram-conversation-workflow.service.js';
import { TelegramSdkService } from './services/omnichannel/telegram/telegram-sdk.service.js';
import { TelegramWebhookReceiverService } from './services/omnichannel/telegram/telegram-webhook-receiver.service.js';
import { LivekitService } from './services/omnichannel/voice-livekit/livekit.service.js';
import { LivekitAgentServerService } from './services/omnichannel/voice-livekit/livekit-agent-server.service.js';

// ─── Observability ───────────────────────────────────────────────────────────
import { LangchainObservabilityService } from './services/observability/langchain-observability.service.js';
import { SalesAssistantPipelineRunRecorderService } from './services/observability/sales-assistant-pipeline-run-recorder.service.js';

// ─── Shared ──────────────────────────────────────────────────────────────────
import { OnboardingService } from './services/onboarding/onboarding.service.js';
import { CountriesDefaultValuesService } from './handbooks/countries-default-values.handbook.js';

// ─── AI Agents ───────────────────────────────────────────────────────────────
import { LangchainChatSkilledSalesAgentService } from './ai-agents/chat-reply-deepagent/ai-langchain-chat-skilled-sales.agent.js';
import { AiOrderInputExtractionFromDialogAgentService } from './ai-agents/chat-reply-deepagent/ai-agents-in-tools/ai-order-input-extraction-from-dialog.agent.js';
import { IndustryPromptComponent } from './ai-agents/chat-reply-deepagent/prompt-components/industry-prompt.component.js';
import { SalesAgentPromptBuilder } from './ai-agents/chat-reply-deepagent/prompt-components/sales-agent-prompt.builder.js';
import { AttachmentSkill } from './ai-agents/chat-reply-deepagent/sales-skills/attachment.skill.js';
import { CalendarHandler } from './ai-agents/chat-reply-deepagent/sales-skills/calendar.handler.js';
import { ChatwootHandoverHandler } from './ai-agents/chat-reply-deepagent/sales-skills/chatwoot-handover.handler.js';
import { CuratedExamplesSkill } from './ai-agents/chat-reply-deepagent/sales-skills/curated-examples.skills.js';
import { FaqFactsSkill } from './ai-agents/chat-reply-deepagent/sales-skills/faq-facts.skill.js';
import { HandoverSkill } from './ai-agents/chat-reply-deepagent/sales-skills/handover.skill.js';
import { NativeInboxHandoverHandler } from './ai-agents/chat-reply-deepagent/sales-skills/native-inbox-handover.handler.js';
import { OfferingsSkill } from './ai-agents/chat-reply-deepagent/sales-skills/offerings.skill.js';
import { OrderSkill } from './ai-agents/chat-reply-deepagent/sales-skills/order.skill.js';
import { PricingHandler } from './ai-agents/chat-reply-deepagent/sales-skills/pricing.handler.js';
import { QuotationSkill } from './ai-agents/chat-reply-deepagent/sales-skills/quotation.skill.js';
import { SchedulingSkill } from './ai-agents/chat-reply-deepagent/sales-skills/scheduling.skill.js';
import { SimplifiedOrderInputToolsHandler } from './ai-agents/chat-reply-deepagent/sales-skills/simplified-order-input-tools.handler.js';
import { SkillsDirectoryService } from './ai-agents/chat-reply-deepagent/sales-skills/skills-directory.service.js';
import { AiOcrGeneralImageParserAgent } from './ai-agents/ocr/ai-ocr-general-image-parser.agent.js';
import { AiOcrBusinessEntityAttachmentExtractionAgent } from './ai-agents/ocr/ai-ocr-business-entity-attachment-extraction.agent.js';
import { AiOcrReceiptsAgentService } from './ai-agents/ocr/ai-ocr-receipts.agent.js';
import { AiSalesAssistantDemoConversationAgentService } from './ai-agents/playground/ai-sales-assistant-demo-conversation.agent.js';
import { AiReceiptModificationAgentService } from './ai-agents/receipts/ai-receipt-modification.agent.js';
import { AiPricingFormulaGenerationAgentService } from './ai-agents/sales-assistant-skill-builder/subagent-tools/functions/ai-pricing-formula-generation.agent.js';
import { AiSchedulingTransformationFunctionGenerationAgentService } from './ai-agents/sales-assistant-skill-builder/subagent-tools/functions/ai-scheduling-transformation-function-generation.agent.js';
import { AiConditionalPromptGenerationAgentService } from './ai-agents/sales-assistant-skill-builder/subagent-tools/instructions/ai-conditional-prompt-generation.agent.js';
import { AiDeterministicCallbackGenerationAgentService } from './ai-agents/sales-assistant-skill-builder/subagent-tools/instructions/ai-deterministic-callback-generation.agent.js';
import { AiDeterministicRouterGenerationAgentService } from './ai-agents/sales-assistant-skill-builder/subagent-tools/instructions/ai-deterministic-router-generation.agent.js';
import { AiInstructionToolFunctionGenerationAgentService } from './ai-agents/sales-assistant-skill-builder/subagent-tools/instructions/ai-instruction-tool-function-generation.agent.js';
import { AiOfferingsJsonSchemaGenerationAgentService } from './ai-agents/sales-assistant-skill-builder/subagent-tools/offerings/ai-offerings-json-schema-generation.agent.js';
import { AiOrderJsonSchemaGenerationAgentService } from './ai-agents/sales-assistant-skill-builder/subagent-tools/orders/ai-order-json-schema-generation.agent.js';
import { AiOrderParameterValidationGenerationAgentService } from './ai-agents/sales-assistant-skill-builder/subagent-tools/orders/ai-order-validation-function-generation.agent.js';

export interface CoreDIOptions {}

export function registerCoreServices(
  container: DependencyContainer,
): void {
  // ─── Host must register first ──────────────────────────────────────────────
  // container.registerInstance(QuotyAIMongoDb, db)

  // ─── Storage Classes ───────────────────────────────────────────────────────
  container.registerSingleton(ConversationStorage);
  container.registerSingleton(AssistantStorage);  
  container.registerSingleton(BusinessStorage);
  container.registerSingleton(TenantStorage);
  container.registerSingleton(ApiKeyStorage);
  container.registerSingleton(LlmConfigStorage);
  container.registerSingleton(AnalyticsStorage);
  container.registerSingleton(DialogsStorage);
  container.registerSingleton(ChangeStreamWatcher);
  container.registerSingleton(VoiceStorage);
  container.registerSingleton(ChatwootStorage);
  container.registerSingleton(ManagementAssistantStorage);
  container.registerSingleton(ObservabilityStorage);
  container.registerSingleton(DlqStorage);
  container.registerSingleton(MongoFileStoreBackend);
  container.registerSingleton(BusinessCodeBaseStorageService);
  container.registerSingleton(SkillMetadataService);
  container.registerSingleton(SalesAssistantSkillsService);

  // ═══════════════════════════════════════════════════════════════════════════════
  // LEVEL 0: No dependencies
  // ═══════════════════════════════════════════════════════════════════════════════
  container.registerSingleton(DynamicRunnerService);
  container.registerSingleton(EncryptionService);
  container.registerSingleton(GcpStorageService);
  container.registerSingleton(RateLimiterService);
  container.registerSingleton(VectorEmbeddingService);
  container.registerSingleton(I18nService);
  container.registerSingleton(ConversationTaskQueueConfigService);
  container.registerSingleton(EventQueueConfigService);
  container.registerSingleton(IdempotencyService);
  container.registerSingleton(ChatwootOperationsService);
  container.registerSingleton(FacebookSdkService);
  container.registerSingleton(TelegramSdkService);
  container.registerSingleton(LivekitAgentServerService);
  container.registerSingleton(FirebaseAuthProvider);
  container.registerSingleton(CountriesDefaultValuesService);
  container.registerSingleton(IndustryPromptComponent);
  container.registerSingleton(AttachmentSkill);
  container.registerSingleton(OfferingsSkill);
  container.registerSingleton(AiSalesAssistantDemoConversationAgentService);
  container.registerSingleton(AiReceiptModificationAgentService);

  // ═══════════════════════════════════════════════════════════════════════════════
  // LEVEL 1: db only
  // ═══════════════════════════════════════════════════════════════════════════════
  container.registerSingleton(SalesAssistantConversationStateService);
  container.registerSingleton(SalesAssistantSkillScaffoldService);
  container.registerSingleton(SalesAssistantSkillsService);
  container.registerSingleton(SalesAssistantSkillBuilderLangChainProtocolService);
  container.registerSingleton(VoiceTranscriptService);
  container.registerSingleton(LangchainObservabilityService);
  container.registerSingleton(ChatwootInboxBridgeService);
  container.registerSingleton(LivekitService);
  container.registerSingleton(UnifiedDLQService);

  // ═══════════════════════════════════════════════════════════════════════════════
  // LEVEL 2: db + level 0 deps
  // ═══════════════════════════════════════════════════════════════════════════════
  container.registerSingleton(LlmConfigService);
  container.registerSingleton(UnifiedNativeInboxConversationService);
  container.registerSingleton(AttachmentSendingService);
  container.registerSingleton(DeterministicRouterExecutorService);
  container.registerSingleton(SalesAssistantPipelineRunRecorderService);
  container.registerSingleton(ConversationTaskQueueService);
  container.registerSingleton(UnifiedEventQueueService);
  container.registerSingleton(AiOrderInputExtractionFromDialogAgentService);
  container.registerSingleton(SalesAgentPromptBuilder);
  container.registerSingleton(PricingHandler);
  container.registerSingleton(SimplifiedOrderInputToolsHandler);
  container.registerSingleton(CuratedExamplesSkill);
  container.registerSingleton(NativeInboxHandoverHandler);
  container.registerSingleton(CalendarHandler);
  container.registerSingleton(OmnichannelMessageAttachmentsService);
  container.registerSingleton(DeterministicCallbackExecutorService);
  container.registerSingleton(AiPricingFormulaGenerationAgentService);
  container.registerSingleton(AiSchedulingTransformationFunctionGenerationAgentService);
  container.registerSingleton(AiConditionalPromptGenerationAgentService);
  container.registerSingleton(AiDeterministicCallbackGenerationAgentService);
  container.registerSingleton(AiDeterministicRouterGenerationAgentService);
  container.registerSingleton(AiInstructionToolFunctionGenerationAgentService);
  container.registerSingleton(AiOfferingsJsonSchemaGenerationAgentService);
  container.registerSingleton(AiOrderJsonSchemaGenerationAgentService);
  container.registerSingleton(AiOrderParameterValidationGenerationAgentService);

  // ═══════════════════════════════════════════════════════════════════════════════
  // LEVEL 3: depends on level 1-2 services
  // ═══════════════════════════════════════════════════════════════════════════════
  container.registerSingleton(CrossTenantAnalyticalEventNotificationService);
  container.registerSingleton(CrossTenantAnalyticalEventService);
  container.registerSingleton(TenantService);
  container.registerSingleton(ApiKeyService);
  container.registerSingleton(ChatwootMessageService);
  container.registerSingleton(ChatwootConversationsService);
  container.registerSingleton(ExternalChatwootService);
  container.registerSingleton(GoogleCalendarService);
  container.registerSingleton(DialogsService);
  container.registerSingleton(OrderSkill);
  container.registerSingleton(QuotationSkill);
  container.registerSingleton(SchedulingSkill);
  container.registerSingleton(HandoverSkill);
  container.registerSingleton(ChatwootHandoverHandler);
  container.registerSingleton(FaqFactsSkill);
  container.registerSingleton(SkillsDirectoryService);
  container.registerSingleton(LangchainChatSkilledSalesAgentService);
  container.registerSingleton(AgentExecutionService);
  container.registerSingleton(OrderExtractionPhaseService);

  // ═══════════════════════════════════════════════════════════════════════════════
  // LEVEL 4: depends on level 3 services
  // ═══════════════════════════════════════════════════════════════════════════════
  container.registerSingleton(BusinessesService);
  container.registerSingleton(BusinessEntityAttachmentsService);
  container.registerSingleton(BusinessEntityReceiptsService);
  container.registerSingleton(ChatwootWebhookProcessorService);
  container.registerSingleton(SocialMediaScraperService);
  container.registerSingleton(OnboardingService);
  container.registerSingleton(StatelessApiAdapter);
  container.registerSingleton(ChatwootChatAdapter);
  container.registerSingleton(FacebookChatAdapter);
  container.registerSingleton(TelegramChatAdapter);
  container.registerSingleton(LivekitVoiceAdapter);
  container.registerSingleton(ChatbotAdapterRegistryService);
  container.registerSingleton(ChatbotPipelineSetupService);
  container.registerSingleton(UnifiedSalesAssistantChatbotService);
  container.registerSingleton(ManagementBusinessAssistantChatbot);
  container.registerSingleton(ManagementAssistantBuilderService);
  container.registerSingleton(SilentSuggestionService);

  // ═══════════════════════════════════════════════════════════════════════════════
  // LEVEL 5: depends on level 4 services
  // ═══════════════════════════════════════════════════════════════════════════════
  container.registerSingleton(SalesAssistantPlaygroundService);
  container.registerSingleton(FacebookChannelLifecycleService);
  container.registerSingleton(TelegramChannelLifecycleService);

  // ═══════════════════════════════════════════════════════════════════════════════
  // LEVEL 6: depends on level 5 services
  // ═══════════════════════════════════════════════════════════════════════════════
  container.registerSingleton(FacebookConversationWorkflowService);
  container.registerSingleton(TelegramConversationWorkflowService);

  // ═══════════════════════════════════════════════════════════════════════════════
  // LEVEL 7: depends on level 6 services
  // ═══════════════════════════════════════════════════════════════════════════════
  container.registerSingleton(FacebookWebhookReceiverService);
  container.registerSingleton(TelegramWebhookReceiverService);

  // ═══════════════════════════════════════════════════════════════════════════════
  // Auth (depends on services above)
  // ═══════════════════════════════════════════════════════════════════════════════
  container.registerSingleton(ApiTokenAuthProvider);
}
