import { z } from 'zod';
import { Currency } from '../handbooks/currencies.handbook.js';
import { Country } from '../handbooks/countries.handbook.js';

export enum HandoverUrgency {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL'
} export enum HandoverReason {
  COMPLEX_REQUEST = 'COMPLEX_REQUEST',
  TECHNICAL_ISSUE = 'TECHNICAL_ISSUE',
  CUSTOMER_FRUSTRATION = 'CUSTOMER_FRUSTRATION',
  CUSTOMER_REQUESTED = 'CUSTOMER_REQUESTED',
  OUT_OF_SCOPE = 'OUT_OF_SCOPE',
  SENSITIVE_TOPIC = 'SENSITIVE_TOPIC',
  BUSINESS_CRITICAL = 'BUSINESS_CRITICAL',
  OTHER = 'OTHER'
}
export enum CrossTenantAnalyticalEventType {
  USER_SIGNED_UP = 'user:signed_up',
  BUSINESS_ENTITY_CREATED = 'business_entity:created',
  INBOX_CONNECTED = 'inbox:connected',
  ASSISTANT_DEPLOYED = 'assistant:deployed',
  INTEGRATION_ADDED = 'integration:added',
  API_KEY_CREATED = 'api_key:created',
  USER_INVITED = 'user:invited',
  TENANT_UPDATED = 'tenant:updated'
}

export enum VoiceCallDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound'
}

export const VoiceCallDirectionSchema = z.enum(VoiceCallDirection).meta({ ref: 'VoiceCallDirection' });

export enum VoiceCallStatus {
  RINGING = 'ringing',
  ACTIVE = 'active',
  ENDED = 'ended',
  FAILED = 'failed',
  MISSED = 'missed'
}

export const VoiceCallStatusSchema = z.enum(VoiceCallStatus).meta({ ref: 'VoiceCallStatus' });

export enum VoiceProvider {
  DEEPGRAM = 'deepgram',
  WHISPER = 'whisper',
  ASSEMBLYAI = 'assemblyai',
  GOOGLE = 'google'
}

export const VoiceProviderSchema = z.enum(VoiceProvider).meta({ ref: 'VoiceProvider' });

export enum VoiceLanguage {
  ENGLISH = 'en',
  VIETNAMESE = 'vi'
}

export const VoiceLanguageSchema = z.enum(VoiceLanguage).meta({ ref: 'VoiceLanguage' });

export enum SkillLanguage {
  EN = 'en',
  VI = 'vi',
  RU = 'ru'
}

export const SkillLanguageSchema = z.enum(SkillLanguage).meta({ ref: 'SkillLanguage' });

export enum LivekitWebhookEventType {
  ROOM_STARTED = 'room_started',
  ROOM_FINISHED = 'room_finished',
  PARTICIPANT_JOINED = 'participant_joined',
  PARTICIPANT_LEFT = 'participant_left',
  TRACK_PUBLISHED = 'track_published',
  TRACK_UNPUBLISHED = 'track_unpublished',
  EGRESS_STARTED = 'egress_started',
  EGRESS_UPDATED = 'egress_updated',
  EGRESS_ENDED = 'egress_ended'
}

export enum NativeInboxContactSource {
  MANUAL = 'manual',
  IMPORT = 'import',
  API = 'api',
  CHANNEL = 'channel'
}

export enum ChatwootPrivateNoteCategory {
  USER_OCR_ATTACHMENT = 'USER_OCR_ATTACHMENT',
  AI_SILENT_RESPONSE = 'AI_SILENT_RESPONSE',
  ERROR = 'ERROR',
  SYSTEM = 'SYSTEM',
  HANDOVER = 'HANDOVER'
}

export enum ExpectedErrorType {
  INCORRECT_INPUT_VALUE = 'INCORRECT_INPUT_VALUE',
  QUOTATION_RULE_VIOLATION = 'QUOTATION_RULE_VIOLATION'
}

export enum OrderValidationExpectedErrorType {
  MISSING_REQUIRED_FIELD = 'MISSING_REQUIRED_FIELD',
  INVALID_FIELD_VALUE = 'INVALID_FIELD_VALUE',
  OUT_OF_RANGE = 'OUT_OF_RANGE',
  FORBIDDEN_COMBINATION = 'FORBIDDEN_COMBINATION',
  BUSINESS_RULE_VIOLATION = 'BUSINESS_RULE_VIOLATION',
  UNSUPPORTED_INPUT = 'UNSUPPORTED_INPUT'
}

export const OrderValidationExpectedErrorTypeSchema = z.enum(OrderValidationExpectedErrorType).meta({ ref: 'OrderValidationExpectedErrorType' });
export type OrderValidationExpectedErrorTypeEnum = z.infer<typeof OrderValidationExpectedErrorTypeSchema>;

export enum SalesAssistantFunctionTarget {
  PRICING = 'pricing',
  ORDER_VALIDATION = 'orderValidation',
  SCHEDULING = 'scheduling'
}

export const SalesAssistantFunctionTargetSchema = z.enum(SalesAssistantFunctionTarget).meta({ ref: 'SalesAssistantFunctionTarget' });
export type SalesAssistantFunctionTargetEnum = z.infer<typeof SalesAssistantFunctionTargetSchema>;

export enum ProcessingStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed'
}

export enum DialogQuality {
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW'
}

export enum SocialMediaPlatform {
  FACEBOOK = 'facebook',
  INSTAGRAM = 'instagram',
  TIKTOK = 'tiktok'
}

export enum StatelessApiChannelType {
  STATELESS_API = 'STATELESS_API'
}

export enum VoiceInboxChannelType {
  LIVEKIT = 'LIVEKIT'
}

export enum NativeInboxChannelType {
  FACEBOOK = 'FACEBOOK',
  INSTAGRAM = 'INSTAGRAM',
  WHATSAPP = 'WHATSAPP',
  TELEGRAM = 'TELEGRAM'
}

export enum InboxBridgeType {
  CHATWOOT = 'CHATWOOT'
}

export type UnifiedInboxChannelType =
  NativeInboxChannelType |
  InboxBridgeType |
  VoiceInboxChannelType |
  StatelessApiChannelType;

export enum FactTagEnum {
  PRICE = 'PRICE',
  ORDER = 'ORDER',
  AVAILABILITY = 'AVAILABILITY',
  FAQ = 'FAQ',
  SCAFFOLD = 'SCAFFOLD'
}
export enum FactFormatEnum {
  PLAIN = 'plain',
  JSON = 'json',
  YAML = 'yaml',
  MD = 'md'
}

export enum LLMProvider {
  OPENAI = 'openai',
  ANTHROPIC = 'anthropic',
  GOOGLE_GENAI = 'google-genai',
  GOOGLE_VERTEXAI = 'google-vertexai',
  AZURE_OPENAI = 'azure_openai',
  AWS_BEDROCK = 'aws-bedrock',
  COHERE = 'cohere',
  HUGGINGFACE = 'huggingface',
  OLLAMA = 'ollama',
  MISTRAL = 'mistral',
  GROQ = 'groq',
  DEEPSEEK = 'deepseek',
  OPENROUTER = 'openrouter',
  XAI = 'xai',
  YANDEX = 'yandex',
  QWEN = 'qwen',
  TENCENT = 'tencent',
  CEREBRAS = 'cerebras',
  NVIDIA_NIM = 'nvidia-nim',
  CLOUDFLARE_WORKERS = 'cloudflare-workers'
}

export enum LLMProcessType {
  SALES_ASSISTANT = 'SALES_ASSISTANT',
  MANAGEMENT_AGENT = 'MANAGEMENT_AGENT',
  CODING_AGENT = 'CODING_AGENT'
}

export enum LLMOverrideLevel {
  CONVERSATION = 'CONVERSATION',
  INBOX = 'INBOX',
  BUSINESS_ENTITY = 'BUSINESS_ENTITY',
  TENANT = 'TENANT',
  QUOTYAI_DEFAULT = 'QUOTYAI_DEFAULT'
}

export const LLMProcessTypeSchema = z.enum(LLMProcessType).meta({ ref: 'LLMProcessType' });
export type LLMProcessTypeEnum = z.infer<typeof LLMProcessTypeSchema>;

export const LLMOverrideLevelSchema = z.enum(LLMOverrideLevel).meta({ ref: 'LLMOverrideLevel' });
export type LLMOverrideLevelEnum = z.infer<typeof LLMOverrideLevelSchema>;

export enum LLMAgentId {
  AI_PRICING_FORMULA_GENERATION = 'ai-pricing-formula-generation.agent.ts',
  AI_SCHEDULING_TRANSFORMATION = 'ai-scheduling-transformation-function-generation.agent.ts',
  AI_ORDER_JSON_SCHEMA_GENERATION = 'ai-order-json-schema-generation.agent.ts',
  AI_ORDER_VALIDATION_GENERATION = 'ai-order-validation-function-generation.agent.ts',
  AI_OFFERINGS_JSON_SCHEMA_GENERATION = 'ai-offerings-json-schema-generation.agent.ts',
  AI_ORDER_SCHEMA_VALIDATION = 'ai-order-schema-validation.agent.ts',
  AI_ORDER_INPUT_EXTRACTION = 'ai-order-input-extraction-from-dialog.agent.ts',
  AI_SALES_EVOLUTION = 'ai-sales-evolution.agent.ts',
  AI_SALES_FACT_EXTRACTION = 'ai-sales-fact-extraction.agent.ts',
  AI_SALES_FACT_EVOLUTION = 'ai-sales-fact-evolution.agent.ts',
  AI_SALES_INSTRUCTION_EVOLUTION = 'ai-sales-instruction-evolution.agent.ts',
  AI_RECEIPT_MODIFICATION = 'ai-receipt-modification.agent.ts',
  AI_BUSINESS_DATA_EXPORT = 'ai-business-data-export.agent.ts',
  AI_BUSINESS_DATA_IMPORT = 'ai-business-data-import.agent.ts',
  AI_BUSINESS_DATA_MIGRATION = 'ai-business-data-migration.agent.ts',
  AI_LANGCHAIN_CHAT_SKILLED_SALES = 'ai-langchain-chat-skilled-sales.agent.ts',
  AI_SALES_ASSISTANT_DEMO = 'ai-sales-assistant-demo-conversation.agent.ts',
  MANAGEMENT_ASSISTANT_CHATBOT = 'management-assistant.chatbot.ts',
  LIVEKIT_VOICE_SKILLED_SALES = 'ai-livekit-voice-skilled-sales.agent.ts',
  TELEGRAM_CONVERSATION_WORKFLOW = 'telegram-conversation-workflow.service.ts',
  FACEBOOK_CONVERSATION_WORKFLOW = 'facebook-conversation-workflow.service.ts',
  BUSINESS_ENTITY_RECEIPTS = 'business-entity-receipts.service.ts',
  DIALOGS = 'dialogs.service.ts',
  BUSINESS_ENTITY_ATTACHMENTS = 'business-entity-attachments.service.ts',
  BUSINESS_DATA_EXPORT_IMPORT = 'business-data-export-import.service.ts',
  AI_CONDITIONAL_PROMPT_GENERATION = 'ai-conditional-prompt-generation.agent.ts',
  AI_DETERMINISTIC_CALLBACK_GENERATION = 'ai-deterministic-callback-generation.agent.ts',
  AI_DETERMINISTIC_ROUTER_GENERATION = 'ai-deterministic-router-generation.agent.ts',
  AI_INSTRUCTION_TOOL_FUNCTION_GENERATION = 'ai-instruction-tool-function-generation.agent.ts',
  SALES_ASSISTANT_SKILL_BUILDER_DEEP_AGENT = 'sales-assistant-skill-builder-deep-agent.thread.ts',
}

export const LLMAgentIdSchema = z.enum(LLMAgentId).meta({ ref: 'LLMAgentId' });

export enum BillingCycle {
  MONTHLY = 'monthly',
  YEARLY = 'yearly'
}
export enum AssistantRole {
  SALES = 'sales',
  MANAGEMENT = 'management'
}
export enum PaymentMethod {
  CARD = 'card',
  DIGITAL = 'digital',
  CASH = 'cash',
  CRYPTO = 'crypto',
  BANK_TRANSFER = 'bank_transfer'
}

export enum ReceiptType {
  INCOME = 'income',
  EXPENSE = 'expense'
}

export enum AssistantTone {
  PROFESSIONAL = 'professional',
  FRIENDLY = 'friendly'
}

export enum PitchIntensity {
  PASSIVE = 'passive',
  NORMAL = 'normal',
  AGGRESSIVE = 'aggressive'
}

export enum HandoverSensitivity {
  EAGER_ESCALATION = 'eager_escalation',
  DEFAULT = 'default',
  LESS_ESCALATIONS = 'less_escalations'
}

export enum SendingMessageMode {
  SILENT = 'silent',
  ACTIVE = 'active'
}

export enum AssistantSelectorStrategy {
  FIXED_ASSISTANT = 'fixed_assistant',
  DYNAMIC_LATEST = 'dynamic_latest',
}

export enum ConversationReplyActor {
  AI = 'ai',
  HUMAN = 'human'
}

export const ConversationReplyActorSchema = z.enum(ConversationReplyActor).meta({
  ref: 'ConversationReplyActor',
  description: 'Identifies who is responsible for replying to customers: AI = AI assistant, HUMAN = human agent'
});

export enum SalesAssistantInstructionCategory {
  CONSISTENT_PROMPT = 'CONSISTENT_PROMPT',
  CONDITIONAL_PROMPT = 'CONDITIONAL_PROMPT',
  CONSISTENT_PROMPT_AND_TOOL = 'CONSISTENT_PROMPT_AND_TOOL',
  CONDITIONAL_PROMPT_AND_TOOL = 'CONDITIONAL_PROMPT_AND_TOOL',
  DETERMINISTIC_ROUTER = 'DETERMINISTIC_ROUTER',
  DETERMINISTIC_CALLBACK = 'DETERMINISTIC_CALLBACK',
}
export enum IntegrationType {
  GOOGLE_CALENDAR = 'google_calendar'
}
export enum EvolutionSuggestionType {
  SKILL_CREATE = 'SKILL_CREATE',
  INSTRUCTION_CREATE = 'INSTRUCTION_CREATE',
  FACT_CREATE = 'FACT_CREATE',
  EXAMPLE_CREATE = 'EXAMPLE_CREATE',
  PROMPT_ADJUSTMENT_CREATE = 'PROMPT_ADJUSTMENT_CREATE',
  FACT_DELETE = 'FACT_DELETE',
  FACT_UPDATE = 'FACT_UPDATE',
  INSTRUCTION_DELETE = 'INSTRUCTION_DELETE',
  INSTRUCTION_UPDATE = 'INSTRUCTION_UPDATE'
}

/**
 * Direction of the message
 * - INBOUND: message from customer/user
 * - OUTBOUND: message sent to customer (agent or AI)
 * - INTERNAL: internal notes, system events, meta information (not visible to customer)
 */
export enum MessageDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
  INTERNAL = 'internal'
}
/**
 * Message direction
 */
export const MessageDirectionSchema = z.enum(MessageDirection).meta({ ref: 'MessageDirection' });


/**
 * Internal message data types
 * Used for system messages, private notes, handover events, etc.
 */
export enum InternalMessageType {
  NOTE = 'note',
  LOG = 'log',
  ALERT = 'alert',
  HANDOVER = 'handover',
  STATUS_CHANGE = 'status_change',
  AUTOMATION = 'automation'
}

/**
 * Internal message type schema
 */
export const InternalMessageTypeSchema = z.enum(InternalMessageType).meta({ ref: 'InternalMessageType' });

/**
 * Inbox status
 */
export enum NativeInboxStatus {
  ACTIVE = 'active',
  DISABLED = 'disabled',
  DISCONNECTED = 'disconnected'
}

/**
 * Inbox health status levels
 */
export enum InboxHealthLevelEnum {
  HEALTHY = 'healthy',
  DEGRADED = 'degraded',
  ERROR = 'error',
  UNKNOWN = 'unknown'
}

export const InboxHealthLevelSchema = z.enum(InboxHealthLevelEnum).meta({ ref: 'InboxHealthLevel' });
export type InboxHealthLevel = z.infer<typeof InboxHealthLevelSchema>;

/**
 * Inbox status values
 */
export const InboxStatusSchema = z.enum(['active', 'disabled', 'disconnected']).meta({ ref: 'InboxStatus' });
export type InboxStatus = z.infer<typeof InboxStatusSchema>;
/**
 * Message status
 */
export enum MessageStatusEnum {
  PENDING = 'pending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  READ = 'read',
  FAILED = 'failed'
}

export const MessageStatusSchema = z.enum(MessageStatusEnum).meta({ ref: 'MessageStatus' });
export type MessageStatus = z.infer<typeof MessageStatusSchema>;

/**
 * Sender types
 */
export enum SenderTypeEnum {
  CONTACT = 'CONTACT',
  HUMAN_AGENT = 'HUMAN_AGENT',
  AI_SALES_ASSISTANT = 'AI_SALES_ASSISTANT',
  SYSTEM = 'SYSTEM'
}

export const SenderTypeSchema = z.enum(SenderTypeEnum).meta({ ref: 'SenderType' });
export type SenderType = z.infer<typeof SenderTypeSchema>;


export enum ImportDataType {
  FACT_FILES = 'fact-files',
  INSTRUCTIONS = 'instructions',
  CONFIG = 'config',
  ALL = 'all'
}

export enum Industry {
  RESTAURANTS = 'restaurants',
  CAFES = 'cafes',
  HOMESTAY = 'homestay',
  HOTELS = 'hotels',
  CLEANING_SERVICES = 'cleaning_services',
  LAUNDRY_SERVICES = 'laundry_services',
  LANDSCAPING = 'landscaping',
  PLUMBING = 'plumbing',
  ELECTRICAL_SERVICES = 'electrical_services',
  CAR_REPAIR = 'car_repair',
  HAIR_SALONS = 'hair_salons',
  PET_SERVICES = 'pet_services',
  TUTORING_SERVICES = 'tutoring_services',
  PHOTOGRAPHY = 'photography',
  EVENT_PLANNING = 'event_planning',
  MARKETING_ADVERTISING = 'marketing_advertising',
  HEALTH_CLINICS = 'health_clinics',
  DENTAL_SERVICES = 'dental_services',
  SPA_SERVICES = 'spa_services',
  BEAUTY_SALONS = 'beauty_salons',
  FITNESS_GYMS = 'fitness_gyms',
  MASSAGE_THERAPY = 'massage_therapy',
  COSMETIC_SERVICES = 'cosmetic_services',
  REAL_ESTATE = 'real_estate',
  LEGAL_SERVICES = 'legal_services',
  FINANCIAL_SERVICES = 'financial_services',
  IT_SERVICES = 'it_services',
  CONSTRUCTION = 'construction',
  RETAIL = 'retail',
  FOOD_DELIVERY = 'food_delivery',
  CATERING = 'catering',
  BAKERY = 'bakery',
  GROCERY_STORES = 'grocery_stores',
  E_COMMERCE = 'e_commerce',
  EDUCATION = 'education',
  VETERINARY_SERVICES = 'veterinary_services',
  HOME_SERVICES = 'home_services',
  SECURITY_SERVICES = 'security_services',
  WASTE_MANAGEMENT = 'waste_management',
  TELECOMMUNICATIONS = 'telecommunications',
  INSURANCE = 'insurance',
  CONSULTING = 'consulting',
  ENTERTAINMENT = 'entertainment',
  TRAVEL_AGENCIES = 'travel_agencies'
}

/**
 * Dialog quality enum
 */
export const DialogQualitySchema = z.enum(DialogQuality).meta({ ref: 'DialogQuality' });

/**
 * LLM Provider enum
 */
export const LLMProviderSchema = z.enum(LLMProvider).meta({ ref: 'LLMProvider' });

/**
 * Fact tag enum
 */
export const FactTagEnumSchema = z.enum(FactTagEnum).meta({ ref: 'FactTagEnum' });

/**
 * User role enum
 */
export const UserRoleSchema = z.enum(['admin', 'user', 'viewer']).meta({ ref: 'UserRole' });
export type UserRole = z.infer<typeof UserRoleSchema>;

/**
 * User tenant role enum
 */
export const UserTenantRoleSchema = z.enum(['owner', 'admin', 'member', 'viewer']).meta({ ref: 'UserTenantRole' });
export type UserTenantRole = z.infer<typeof UserTenantRoleSchema>;

/**
 * Sort order enum
 */
export const SortOrderSchema = z.enum(['asc', 'desc']).meta({ ref: 'SortOrder' });
export type SortOrder = z.infer<typeof SortOrderSchema>;

/**
 * Unauthorized error code enum
 */
export const UnauthorizedErrorCodeSchema = z.enum(['UNAUTHORIZED', 'TOKEN_EXPIRED', 'TOKEN_INVALID']).meta({ ref: 'UnauthorizedErrorCode' });
export type UnauthorizedErrorCode = z.infer<typeof UnauthorizedErrorCodeSchema>;

/**
 * Message role enum
 */
export enum LlmMessageRole {
  User = 'user',
  Assistant = 'assistant',
  System = 'system'
}
export const LlmMessageRoleSchema = z.enum(LlmMessageRole).meta({ ref: 'LlmMessageRole' });

/**
 * Response format enum
 */
export const ResponseFormatSchema = z.enum(['text', 'json', 'markdown']).meta({ ref: 'ResponseFormat' });
export type ResponseFormat = z.infer<typeof ResponseFormatSchema>;

/**
 * Instruction Category enum (from model)
 */
export const SalesAssistantInstructionCategorySchema = z.enum(SalesAssistantInstructionCategory).meta({ ref: 'SalesAssistantInstructionCategory' });
/**
 * Assistant Tone enum (from model)
 */
export const AssistantToneSchema = z.enum(AssistantTone).meta({ ref: 'AssistantTone' });

/**
 * Pitch Intensity enum (from model)
 */
export const PitchIntensitySchema = z.enum(PitchIntensity).meta({ ref: 'PitchIntensity' });

/**
 * Handover Sensitivity enum
 */
export const HandoverSensitivitySchema = z.enum(HandoverSensitivity).meta({ ref: 'HandoverSensitivity' });

/**
 * Sending message mode enum
 */
export const SendingMessageModeSchema = z.enum(SendingMessageMode).meta({ ref: 'SendingMessageMode' });

export const IndustrySchema = z.enum(Industry).meta({ ref: 'Industry' });

export const CurrencySchema = z.enum(Currency).meta({ ref: 'Currency' });

export const CountrySchema = z.enum(Country).meta({ ref: 'Country' });

/**
 * Receipt type enum (from model)
 */
export const ReceiptTypeSchema = z.enum(ReceiptType).meta({ ref: 'ReceiptType' });

/**
 * Payment method enum
 */
export const PaymentMethodSchema = z.enum(PaymentMethod).meta({ ref: 'PaymentMethod' });

/**
 * Fact format enum (from model)
 */
export const FactFormatEnumSchema = z.enum(FactFormatEnum).meta({ ref: 'FactFormat' });

/**
 * Inbox Bridge Type enum (from model)
 */
export const InboxBridgeTypeSchema = z.enum(InboxBridgeType).meta({ ref: 'InboxBridgeType' });

/**
 * Stateless API channel type enum
 */
export const StatelessApiChannelTypeSchema = z.enum(StatelessApiChannelType).meta({ ref: 'StatelessApiChannelType' });

/**
 * Voice inbox channel type enum
 */
export const VoiceInboxChannelTypeSchema = z.enum(VoiceInboxChannelType).meta({ ref: 'VoiceInboxChannelType' });

/**
 * Native inbox channel type enum
 */
export const NativeInboxChannelTypeSchema = z.enum(NativeInboxChannelType).meta({ ref: 'NativeInboxChannelType' });

/**
 * Unified inbox channel type - union of all channel types
 */
export const UnifiedInboxChannelTypeSchema = z.union([
  NativeInboxChannelTypeSchema,
  InboxBridgeTypeSchema,
  VoiceInboxChannelTypeSchema,
  StatelessApiChannelTypeSchema
]).meta({ ref: 'UnifiedInboxChannelType' });
export type UnifiedInboxChannelTypeEnum = z.infer<typeof UnifiedInboxChannelTypeSchema>;

/**
 * Assistant Role enum (from model)
 */
export const AssistantRoleSchema = z.enum(AssistantRole).meta({ ref: 'AssistantRole' });

/**
 * Import data type enum (using native enum for type compatibility with DTOs)
 */
export const ImportDataTypeSchema = z.enum(ImportDataType).meta({ ref: 'ImportDataType' });

/**
 * Import type enum
 */
export const ImportTypeSchema = z.enum(['all', 'fact-files', 'instructions', 'config']).meta({ ref: 'ImportType' });
export type ImportTypeEnum = z.infer<typeof ImportTypeSchema>;

/**
 * Evolution suggestion status enum
 */
export const EvolutionSuggestionStatusSchema = z.enum(['pending', 'approved', 'rejected']).meta({ ref: 'EvolutionSuggestionStatus' });

/**
 * Evolution suggestion type enum
 */
export const EvolutionSuggestionTypeSchema = z.enum(EvolutionSuggestionType).meta({ ref: 'EvolutionSuggestionType' });

/**
 * Assistant assignment mode enum
 */
export const AssistantSelectorStrategySchema = z.enum(AssistantSelectorStrategy).meta({ ref: 'AssistantSelectorStrategy' });
export type AssistantSelectorStrategyEnum = z.infer<typeof AssistantSelectorStrategySchema>;

export enum TestStatus {
  PASSED = 'passed',
  FAILED = 'failed',
  SKIPPED = 'skipped'
}

export const TestStatusSchema = z.enum(TestStatus).meta({ ref: 'TestStatus' });
export type TestStatusEnum = z.infer<typeof TestStatusSchema>;

export enum JsonSchemaType {
  OFFERINGS = 'OFFERINGS',
  ORDER = 'ORDER',
}

export const JsonSchemaTypeSchema = z.enum(JsonSchemaType).meta({ ref: 'JsonSchemaType' });
export type JsonSchemaTypeEnum = z.infer<typeof JsonSchemaTypeSchema>;

export enum JsonSchemaCompletenessTestCategory {
  CATEGORY_EXISTS = 'CATEGORY_EXISTS',
  CATEGORY_TYPE = 'CATEGORY_TYPE',
  PROPERTY_EXISTS = 'PROPERTY_EXISTS',
  PROPERTY_TYPE = 'PROPERTY_TYPE',
  ENUM_COMPLETE = 'ENUM_COMPLETE',
  ENUM_NO_HALLUCINATION = 'ENUM_NO_HALLUCINATION',
  ENUM_NO_HALLUCINATION_VALUE = 'ENUM_NO_HALLUCINATION_VALUE',
  NO_HALLUCINATION = 'NO_HALLUCINATION',
  NO_LEAKAGE = 'NO_LEAKAGE',
  DESCRIPTION_PRESENT = 'DESCRIPTION_PRESENT',
  NESTING_DEPTH = 'NESTING_DEPTH',
  REQUIRED_FIELDS = 'REQUIRED_FIELDS'
}
export const JsonSchemaCompletenessTestCategorySchema = z.enum(JsonSchemaCompletenessTestCategory).meta({ ref: 'JsonSchemaCompletenessTestCategory' });
export type JsonSchemaCompletenessTestCategoryEnum = z.infer<typeof JsonSchemaCompletenessTestCategorySchema>;

export enum JsonSchemaCategoryType {
  ARRAY = 'array',
  OBJECT = 'object'
}

export const JsonSchemaCategoryTypeSchema = z.enum(JsonSchemaCategoryType).meta({ ref: 'JsonSchemaCategoryType' });
export type JsonSchemaCategoryTypeEnum = z.infer<typeof JsonSchemaCategoryTypeSchema>;

export enum JsonSchemaPrimitiveType {
  STRING = 'string',
  NUMBER = 'number',
  BOOLEAN = 'boolean',
  ARRAY = 'array'
}

export const JsonSchemaPrimitiveTypeSchema = z.enum(JsonSchemaPrimitiveType).meta({ ref: 'JsonSchemaPrimitiveType' });
export type JsonSchemaPrimitiveTypeEnum = z.infer<typeof JsonSchemaPrimitiveTypeSchema>;

export enum DeepAgentRunMode {
  AUTO = 'auto',
  APPROVAL_REQUIRED = 'approval-required'
}

export const DeepAgentRunModeSchema = z.enum(DeepAgentRunMode).meta({ ref: 'DeepAgentRunMode' });

export enum AllowedDecision {
  APPROVE = 'approve',
  EDIT = 'edit',
  REJECT = 'reject'
}

export const AllowedDecisionSchema = z.enum(AllowedDecision).meta({ ref: 'AllowedDecision' });

export enum BusinessCodeBaseGenerationState {
  DRAFT = 'draft',
  PROPOSED = 'proposed',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PROMOTED = 'promoted',
  ROLLED_BACK = 'rolled_back',
}

export const BusinessCodeBaseGenerationStateSchema = z.enum(BusinessCodeBaseGenerationState).meta({ ref: 'BusinessCodeBaseGenerationState' });

export enum BusinessCodeBaseStagingAreaState {
  OPEN = 'open',
  SEALED = 'sealed',
  ABANDONED = 'abandoned',
}

export const BusinessCodeBaseStagingAreaStateSchema = z.enum(BusinessCodeBaseStagingAreaState).meta({ ref: 'BusinessCodeBaseStagingAreaState' });

export enum BusinessCodeBaseEnvironmentEventAction {
  SEED = 'seed',
  PROMOTE = 'promote',
  ROLLBACK = 'rollback',
  RESET = 'reset',
  CLEAN = 'clean',
}

export const BusinessCodeBaseEnvironmentEventActionSchema = z.enum(BusinessCodeBaseEnvironmentEventAction).meta({ ref: 'BusinessCodeBaseEnvironmentEventAction' });

export enum BusinessCodeBaseEnvironmentName {
  NEXT = 'next',
  LIVE = 'live',
}

export const BusinessCodeBaseEnvironmentNameSchema = z.enum(BusinessCodeBaseEnvironmentName).meta({ ref: 'BusinessCodeBaseEnvironmentName' });

export enum BusinessCodeBaseFileChangeAction {
  ADDED = 'added',
  MODIFIED = 'modified',
  REMOVED = 'removed',
}

export const BusinessCodeBaseFileChangeActionSchema = z.enum(BusinessCodeBaseFileChangeAction).meta({ ref: 'BusinessCodeBaseFileChangeAction' });

export enum BusinessCodeBaseFileStorageKind {
  INLINE = 'inline',
  S3 = 's3',
  GCS = 'gcs',
}

export const BusinessCodeBaseFileStorageKindSchema = z.enum(BusinessCodeBaseFileStorageKind).meta({ ref: 'BusinessCodeBaseFileStorageKind' });

export enum AgentResponseStatus {
  COMPLETED = 'completed',
  PENDING_APPROVAL = 'pending_approval',
  ERROR = 'error'
}

export const AgentResponseStatusSchema = z.enum(AgentResponseStatus).meta({ ref: 'AgentResponseStatus' });

export enum AgentFactSessionStatus {
  PENDING = 'pending',
  PENDING_APPROVAL = 'pending_approval',
  COMPLETED = 'completed',
  ERROR = 'error'
}

export const AgentFactSessionStatusSchema = z.enum(AgentFactSessionStatus).meta({ ref: 'AgentFactSessionStatus' });

export enum SkillNodeLoader {
  ROUTER = 'router',
  SYSTEM_PROMPT = 'system_prompt',
  CALLBACK = 'callback',
  PRICING_FORMULA = 'pricing_formula',
  OFFERINGS_SCHEMA = 'offerings_schema',
  ORDER_SCHEMA = 'order_schema',
  ORDER_VALIDATION_FUNCTION = 'order_validation_function',
  SCHEDULING_FUNCTION = 'scheduling_function',
}

export const SkillNodeLoaderSchema = z.enum(SkillNodeLoader).meta({ ref: 'SkillNodeLoader' });

export const LOCKED_SKILL_NAMES: Record<SkillNodeLoader, string> = {
  [SkillNodeLoader.ROUTER]: 'router',
  [SkillNodeLoader.SYSTEM_PROMPT]: 'system-prompt',
  [SkillNodeLoader.CALLBACK]: 'callback',
  [SkillNodeLoader.PRICING_FORMULA]: 'pricing-rules',
  [SkillNodeLoader.OFFERINGS_SCHEMA]: 'offerings',
  [SkillNodeLoader.ORDER_SCHEMA]: 'order-schema',
  [SkillNodeLoader.ORDER_VALIDATION_FUNCTION]: 'validation',
  [SkillNodeLoader.SCHEDULING_FUNCTION]: 'scheduling',
};

export enum SalesAssistantLockedSkillResource {
  SKILL_MD = '/skill.md',
  REFERENCE_MD = '/reference.md',
  SCRIPTS_FUNCTION_JS = '/scripts/function.js',
  SCRIPTS_CONDITION_JS = '/scripts/condition.js',
  SCHEMA_SCHEMA_JSON = '/schema/schema.json',
  SCHEMA_SCHEMA_TS = '/schema/schema.ts',
  SCHEMA_DEREFERENCED_JSON = '/schema/dereferenced.json',
  CONFIG_ROUTE_ACTIONS_JSON = '/config/routeActions.json',
  CONFIG_ATTACHMENT_IDS_JSON = '/config/attachmentIds.json',
  TOOLS_TOOL_JSON = '/tools/tool.json',
}

export const SalesAssistantLockedSkillResourceSchema = z.enum(SalesAssistantLockedSkillResource).meta({ ref: 'SalesAssistantLockedSkillResource' });

export interface SalesAssistantLockedSkillConfiguration {
  readonly name: string;
  readonly lockedBy: SkillNodeLoader;
  readonly requiredResources: readonly SalesAssistantLockedSkillResource[];
  readonly generatedResources: readonly SalesAssistantLockedSkillResource[];
  readonly userEditableResources: readonly SalesAssistantLockedSkillResource[];
}

export const SALES_ASSISTANT_LOCKED_SKILL_CONFIGURATIONS: Record<SkillNodeLoader, SalesAssistantLockedSkillConfiguration> = {
  [SkillNodeLoader.SYSTEM_PROMPT]: {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.SYSTEM_PROMPT],
    lockedBy: SkillNodeLoader.SYSTEM_PROMPT,
    requiredResources: [SalesAssistantLockedSkillResource.SKILL_MD, SalesAssistantLockedSkillResource.REFERENCE_MD],
    generatedResources: [],
    userEditableResources: [SalesAssistantLockedSkillResource.REFERENCE_MD],
  },
  [SkillNodeLoader.OFFERINGS_SCHEMA]: {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.OFFERINGS_SCHEMA],
    lockedBy: SkillNodeLoader.OFFERINGS_SCHEMA,
    requiredResources: [SalesAssistantLockedSkillResource.SKILL_MD, SalesAssistantLockedSkillResource.REFERENCE_MD],
    generatedResources: [
      SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON,
      SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS,
      SalesAssistantLockedSkillResource.SCHEMA_DEREFERENCED_JSON,
    ],
    userEditableResources: [
      SalesAssistantLockedSkillResource.REFERENCE_MD,
      SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON,
    ],
  },
  [SkillNodeLoader.ORDER_SCHEMA]: {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA],
    lockedBy: SkillNodeLoader.ORDER_SCHEMA,
    requiredResources: [SalesAssistantLockedSkillResource.SKILL_MD, SalesAssistantLockedSkillResource.REFERENCE_MD],
    generatedResources: [
      SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON,
      SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS,
      SalesAssistantLockedSkillResource.SCHEMA_DEREFERENCED_JSON,
    ],
    userEditableResources: [
      SalesAssistantLockedSkillResource.REFERENCE_MD,
      SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON,
    ],
  },
  [SkillNodeLoader.PRICING_FORMULA]: {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.PRICING_FORMULA],
    lockedBy: SkillNodeLoader.PRICING_FORMULA,
    requiredResources: [SalesAssistantLockedSkillResource.SKILL_MD, SalesAssistantLockedSkillResource.REFERENCE_MD],
    generatedResources: [SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS],
    userEditableResources: [
      SalesAssistantLockedSkillResource.REFERENCE_MD,
      SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
    ],
  },
  [SkillNodeLoader.SCHEDULING_FUNCTION]: {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.SCHEDULING_FUNCTION],
    lockedBy: SkillNodeLoader.SCHEDULING_FUNCTION,
    requiredResources: [SalesAssistantLockedSkillResource.SKILL_MD, SalesAssistantLockedSkillResource.REFERENCE_MD],
    generatedResources: [SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS],
    userEditableResources: [
      SalesAssistantLockedSkillResource.REFERENCE_MD,
      SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
    ],
  },
  [SkillNodeLoader.ORDER_VALIDATION_FUNCTION]: {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_VALIDATION_FUNCTION],
    lockedBy: SkillNodeLoader.ORDER_VALIDATION_FUNCTION,
    requiredResources: [SalesAssistantLockedSkillResource.SKILL_MD, SalesAssistantLockedSkillResource.REFERENCE_MD],
    generatedResources: [SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS],
    userEditableResources: [
      SalesAssistantLockedSkillResource.REFERENCE_MD,
      SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
    ],
  },
  [SkillNodeLoader.ROUTER]: {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.ROUTER],
    lockedBy: SkillNodeLoader.ROUTER,
    requiredResources: [
      SalesAssistantLockedSkillResource.SKILL_MD,
      SalesAssistantLockedSkillResource.REFERENCE_MD,
      SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
      SalesAssistantLockedSkillResource.CONFIG_ROUTE_ACTIONS_JSON,
    ],
    generatedResources: [
      SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
      SalesAssistantLockedSkillResource.CONFIG_ROUTE_ACTIONS_JSON,
    ],
    userEditableResources: [
      SalesAssistantLockedSkillResource.REFERENCE_MD,
      SalesAssistantLockedSkillResource.CONFIG_ROUTE_ACTIONS_JSON,
      SalesAssistantLockedSkillResource.CONFIG_ATTACHMENT_IDS_JSON,
    ],
  },
  [SkillNodeLoader.CALLBACK]: {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.CALLBACK],
    lockedBy: SkillNodeLoader.CALLBACK,
    requiredResources: [SalesAssistantLockedSkillResource.SKILL_MD, SalesAssistantLockedSkillResource.REFERENCE_MD],
    generatedResources: [SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS],
    userEditableResources: [
      SalesAssistantLockedSkillResource.REFERENCE_MD,
      SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
    ],
  },
};
export const LlmSelectionStrategySchema = z.enum(['priority', 'loop']);

export enum SkillBuilderIntentMode {
  QUERY = 'query',
  UPDATE = 'update',
}

export const SkillBuilderIntentModeSchema = z.enum(SkillBuilderIntentMode).meta({ ref: 'SkillBuilderIntentMode' });
export type SkillBuilderIntentModeEnum = z.infer<typeof SkillBuilderIntentModeSchema>;

export const SalesAssistantSkillBuilderIntentClassificationSchema = z.object({
  mode: SkillBuilderIntentModeSchema,
  pattern: z.string().nullable(),
  confidence: z.number().min(0).max(1),
}).meta({ ref: 'SalesAssistantSkillBuilderIntentClassification' });
export type SalesAssistantSkillBuilderIntentClassification = z.infer<typeof SalesAssistantSkillBuilderIntentClassificationSchema>;

// ── Pipeline / phase status ──────────────────────────────────────────────────

export enum PhaseStatus {
  RUNNING = 'running',
  SUCCESS = 'success',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  NO_INSTRUCTIONS = 'no_instructions',
}
export const PhaseStatusSchema = z.enum(PhaseStatus).meta({ ref: 'PhaseStatus' });

export enum PipelineRunStatus {
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}
export const PipelineRunStatusSchema = z.enum(PipelineRunStatus).meta({ ref: 'PipelineRunStatus' });

// ── Agent / todo status ──────────────────────────────────────────────────────

export enum TodoStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
}
export const TodoStatusSchema = z.enum(TodoStatus).meta({ ref: 'TodoStatus' });
export type TodoStatusType = z.infer<typeof TodoStatusSchema>;

// ── Tenant role ──────────────────────────────────────────────────────────────

export enum TenantRole {
  ADMIN = 'admin',
  MEMBER = 'member',
}
export const TenantRoleSchema = z.enum(TenantRole).meta({ ref: 'TenantRole' });

// ── OCR metadata ─────────────────────────────────────────────────────────────

export enum ImageQuality {
  EXCELLENT = 'excellent',
  GOOD = 'good',
  FAIR = 'fair',
  POOR = 'poor',
}
export const ImageQualitySchema = z.enum(ImageQuality).meta({ ref: 'ImageQuality' });

export enum ImageOrientation {
  LANDSCAPE = 'landscape',
  PORTRAIT = 'portrait',
  SQUARE = 'square',
}
export const ImageOrientationSchema = z.enum(ImageOrientation).meta({ ref: 'ImageOrientation' });

export enum TextDensity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
}
export const TextDensitySchema = z.enum(TextDensity).meta({ ref: 'TextDensity' });

export enum ImageOcrVisualElementType {
  TABLE = 'table',
  LIST = 'list',
  CHART = 'chart',
  DIAGRAM = 'diagram',
  SIGNATURE = 'signature',
  STAMP = 'stamp',
  LOGO = 'logo',
  BARCODE = 'barcode',
  QRCODE = 'qrcode',
  PHOTO = 'photo',
  ICON = 'icon',
  OTHER = 'other',
}
export const ImageOcrVisualElementTypeSchema = z.enum(ImageOcrVisualElementType).meta({ ref: 'ImageOcrVisualElementType' });

export enum ImageOcrKeyInformationCategory {
  PERSON = 'person',
  ORGANIZATION = 'organization',
  LOCATION = 'location',
  DATE = 'date',
  TIME = 'time',
  MONEY = 'money',
  PERCENTAGE = 'percentage',
  CONTACT = 'contact',
  ADDRESS = 'address',
  PRODUCT = 'product',
  SERVICE = 'service',
  DOCUMENT_TYPE = 'document_type',
  REFERENCE_ID = 'reference_id',
  STATUS = 'status',
  TERMS = 'terms',
  CONDITIONS = 'conditions',
  OTHER = 'other',
}
export const ImageOcrKeyInformationCategorySchema = z.enum(ImageOcrKeyInformationCategory).meta({ ref: 'ImageOcrKeyInformationCategory' });

// ── Delivery / notification status ───────────────────────────────────────────

export enum DeliveryStatus {
  PENDING = 'pending',
  DELIVERED = 'delivered',
  FAILED = 'failed',
}
export const DeliveryStatusSchema = z.enum(DeliveryStatus).meta({ ref: 'DeliveryStatus' });

// ── Observability ────────────────────────────────────────────────────────────

export enum LlmObservabilitySource {
  LANGCHAIN = 'langchain',
  CUSTOM = 'custom',
}
export const LlmObservabilitySourceSchema = z.enum(LlmObservabilitySource).meta({ ref: 'LlmObservabilitySource' });

// ── Connection status ────────────────────────────────────────────────────────

export enum ConnectionStatus {
  CONNECTED = 'connected',
  DISCONNECTED = 'disconnected',
  CHECKING = 'checking',
  ERROR = 'error',
}
export const ConnectionStatusSchema = z.enum(ConnectionStatus).meta({ ref: 'ConnectionStatus' });

// ── Facebook ─────────────────────────────────────────────────────────────────

export enum FacebookTokenStatus {
  VALID = 'valid',
  INVALID = 'invalid',
  EXPIRED = 'expired',
}
export const FacebookTokenStatusSchema = z.enum(FacebookTokenStatus).meta({ ref: 'FacebookTokenStatus' });

export enum FacebookAttachmentType {
  IMAGE = 'image',
  VIDEO = 'video',
  AUDIO = 'audio',
  FILE = 'file',
  LOCATION = 'location',
  FALLBACK = 'fallback',
}
export const FacebookAttachmentTypeSchema = z.enum(FacebookAttachmentType).meta({ ref: 'FacebookAttachmentType' });

// ── Telegram ─────────────────────────────────────────────────────────────────

export enum TelegramTokenStatus {
  VALID = 'valid',
  INVALID = 'invalid',
  REVOKED = 'revoked',
}
export const TelegramTokenStatusSchema = z.enum(TelegramTokenStatus).meta({ ref: 'TelegramTokenStatus' });

export enum TelegramChatType {
  PRIVATE = 'private',
  GROUP = 'group',
  SUPERGROUP = 'supergroup',
  CHANNEL = 'channel',
}
export const TelegramChatTypeSchema = z.enum(TelegramChatType).meta({ ref: 'TelegramChatType' });

export enum TelegramMessageType {
  TEXT = 'text',
  PHOTO = 'photo',
  VIDEO = 'video',
  AUDIO = 'audio',
  VOICE = 'voice',
  DOCUMENT = 'document',
  LOCATION = 'location',
  CONTACT = 'contact',
  STICKER = 'sticker',
  ANIMATION = 'animation',
  VIDEO_NOTE = 'video_note',
  POLL = 'poll',
  CHECKLIST = 'checklist',
  PAID_MEDIA = 'paid_media',
}
export const TelegramMessageTypeSchema = z.enum(TelegramMessageType).meta({ ref: 'TelegramMessageType' });

export enum ParseMode {
  HTML = 'HTML',
  MARKDOWN = 'Markdown',
  MARKDOWN_V2 = 'MarkdownV2',
}
export const ParseModeSchema = z.enum(ParseMode).meta({ ref: 'ParseMode' });

// ── Native inbox attachment ──────────────────────────────────────────────────

export enum NativeInboxAttachmentType {
  IMAGE = 'image',
  VIDEO = 'video',
  FILE = 'file',
}
export const NativeInboxAttachmentTypeSchema = z.enum(NativeInboxAttachmentType).meta({ ref: 'NativeInboxAttachmentType' });

// ── Voice / transcript ───────────────────────────────────────────────────────

export enum TranscriptSpeaker {
  CALLER = 'caller',
  AGENT = 'agent',
}
export const TranscriptSpeakerSchema = z.enum(TranscriptSpeaker).meta({ ref: 'TranscriptSpeaker' });

// ── Chatwoot ─────────────────────────────────────────────────────────────────

export enum ReviewedConversationSortField {
  REVIEWED_AT = 'reviewedAt',
  CREATED_AT = 'createdAt',
}
export const ReviewedConversationSortFieldSchema = z.enum(ReviewedConversationSortField).meta({ ref: 'ReviewedConversationSortField' });

// ── Receipt ──────────────────────────────────────────────────────────────────

export enum ReceiptAction {
  DELETE = 'delete',
  UPDATE = 'update',
}
export const ReceiptActionSchema = z.enum(ReceiptAction).meta({ ref: 'ReceiptAction' });

// ── OCR input mode ───────────────────────────────────────────────────────────

export enum OcrInputMode {
  IMAGE = 'image',
  TEXT = 'text',
}
export const OcrInputModeSchema = z.enum(OcrInputMode).meta({ ref: 'OcrInputMode' });


