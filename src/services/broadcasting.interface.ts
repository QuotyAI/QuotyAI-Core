import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';

// ============================================================================
// Omnichannel Broadcast Event Types (shared between core interface and backend impl)
// ============================================================================

export enum BroadcastOmnichannelUIEventType {
  MESSAGE_NEW = 'message:new',
  MESSAGE_UPDATE = 'message:update',
  MESSAGE_DELETE = 'message:delete',
  CONVERSATION_CREATE = 'conversation:create',
  CONVERSATION_UPDATE = 'conversation:update',
  CONVERSATION_DELETE = 'conversation:delete',
  CONTACT_CREATE = 'contact:create',
  CONTACT_UPDATE = 'contact:update',
  HANDOVER_TO_AGENT = 'handover:to_agent',
  HANDOVER_TO_AI = 'handover:to_ai',
  MESSAGE_STATUS_DELIVERED = 'message:status:delivered',
  MESSAGE_STATUS_READ = 'message:status:read',
  TYPING_START = 'typing:start',
  TYPING_STOP = 'typing:stop',
}

export interface BaseOmnichannelUIBroadcastEvent {
  type: BroadcastOmnichannelUIEventType;
  channel: string;
  tenantId: ObjectId;
  timestamp: Date;
}

export interface ConversationBroadcastOmnichannelUIEvent extends BaseOmnichannelUIBroadcastEvent {
  type:
    | BroadcastOmnichannelUIEventType.CONVERSATION_CREATE
    | BroadcastOmnichannelUIEventType.CONVERSATION_UPDATE
    | BroadcastOmnichannelUIEventType.CONVERSATION_DELETE;
  conversationId: string;
  inboxId: string;
  customerId?: string;
  metadata?: Record<string, unknown>;
}

export interface TypingBroadcastOmnichannelUIEvent extends BaseOmnichannelUIBroadcastEvent {
  type:
    | BroadcastOmnichannelUIEventType.TYPING_START
    | BroadcastOmnichannelUIEventType.TYPING_STOP;
  conversationId: string;
  inboxId: string;
  senderId: string;
  isTyping: boolean;
}

// Minimal message shape needed by the interface (avoids importing full schema types)
export interface BroadcastMessage {
  _id: unknown;
  channel: string;
  tenantId: ObjectId;
  conversationId: ObjectId | string;
  inboxId: ObjectId | string;
  createdAt: Date;
  [key: string]: unknown;
}

// ============================================================================
// Omnichannel UI Event Broadcasting Interface
// ============================================================================

export interface IEventBroadcastingService {
  setServer(server: unknown): void;
  broadcastConversationEvent(event: ConversationBroadcastOmnichannelUIEvent): void;
  broadcastNewMessage(message: BroadcastMessage): void;
  broadcastTyping(event: TypingBroadcastOmnichannelUIEvent): void;
}

export class NoopEventBroadcastingService implements IEventBroadcastingService {
  private readonly logger = getLogger('NoopEventBroadcastingService');

  setServer(_server: unknown): void {
    this.logger.debug('NoopEventBroadcastingService: setServer called (no-op)');
  }

  broadcastConversationEvent(_event: ConversationBroadcastOmnichannelUIEvent): void {}
  broadcastNewMessage(_message: BroadcastMessage): void {}
  broadcastTyping(_event: TypingBroadcastOmnichannelUIEvent): void {}
}

// ============================================================================
// Sales Assistant Builder Broadcast Event Types
// ============================================================================

export enum BroadcastSalesAssistantBuilderEventType {
  BUILD_STARTED = 'assistant:build:started',
  BUILD_COMPLETED = 'assistant:build:completed',
  BUILD_FAILED = 'assistant:build:failed',
  BUILD_SAVED = 'assistant:build:saved',
  SCHEMA_GENERATION_STARTED = 'assistant:schema:generation:started',
  SCHEMA_GENERATION_COMPLETED = 'assistant:schema:generation:completed',
  INSTRUCTIONS_SNAPSHOT_BUILT = 'assistant:instructions:snapshot:built',
  ATTACHMENTS_SNAPSHOT_BUILT = 'assistant:attachments:snapshot:built',
  BUSINESS_SNAPSHOT_BUILT = 'assistant:business:snapshot:built',
  USER_CONFIG_BUILT = 'assistant:user:config:built',
  SCHEMA_REUSE_DECIDED = 'assistant:schema:reuse:decided',
  OFFERINGS_SCHEMA_GENERATED = 'assistant:agent:offerings:schema:generated',
  ORDER_SCHEMA_GENERATED = 'assistant:agent:order:schema:generated',
  PRICING_FORMULA_GENERATED = 'assistant:agent:pricing:formula:generated',
  SCHEDULING_FUNCTION_GENERATED = 'assistant:agent:scheduling:function:generated',
  ORDER_VALIDATION_GENERATED = 'assistant:agent:order:validation:generated',
}

export interface BaseSalesAssistantBuilderBroadcastEvent {
  type: BroadcastSalesAssistantBuilderEventType;
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  assistantId?: ObjectId;
  timestamp: Date;
}

export interface BuildStartedBroadcastEvent extends BaseSalesAssistantBuilderBroadcastEvent {
  type: BroadcastSalesAssistantBuilderEventType.BUILD_STARTED;
  assistantName?: string;
  forceSchemaRegeneration?: boolean;
}

export interface BuildCompletedBroadcastEvent extends BaseSalesAssistantBuilderBroadcastEvent {
  type: BroadcastSalesAssistantBuilderEventType.BUILD_COMPLETED;
  assistantId: ObjectId;
}

export interface BuildFailedBroadcastEvent extends BaseSalesAssistantBuilderBroadcastEvent {
  type: BroadcastSalesAssistantBuilderEventType.BUILD_FAILED;
  error: string;
}

export interface BuildSavedBroadcastEvent extends BaseSalesAssistantBuilderBroadcastEvent {
  type: BroadcastSalesAssistantBuilderEventType.BUILD_SAVED;
  assistantId: ObjectId;
}

export interface SchemaGenerationStartedBroadcastEvent
  extends BaseSalesAssistantBuilderBroadcastEvent {
  type: BroadcastSalesAssistantBuilderEventType.SCHEMA_GENERATION_STARTED;
  schemas: string[];
}

export interface SchemaGenerationCompletedBroadcastEvent
  extends BaseSalesAssistantBuilderBroadcastEvent {
  type: BroadcastSalesAssistantBuilderEventType.SCHEMA_GENERATION_COMPLETED;
  offeringsSchemaLength: number;
  orderSchemaLength: number;
  pricingFormulaLength: number;
  schedulingFunctionLength: number;
  orderValidationLength: number;
}

export interface SchemaReuseDecidedBroadcastEvent
  extends BaseSalesAssistantBuilderBroadcastEvent {
  type: BroadcastSalesAssistantBuilderEventType.SCHEMA_REUSE_DECIDED;
  shouldReuse: boolean;
  reason: string;
}

export interface OfferingsSchemaGeneratedBroadcastEvent
  extends BaseSalesAssistantBuilderBroadcastEvent {
  type: BroadcastSalesAssistantBuilderEventType.OFFERINGS_SCHEMA_GENERATED;
  jsonSchema: string;
  tsSchema: string;
}

export interface OrderSchemaGeneratedBroadcastEvent
  extends BaseSalesAssistantBuilderBroadcastEvent {
  type: BroadcastSalesAssistantBuilderEventType.ORDER_SCHEMA_GENERATED;
  jsonSchema: string;
  tsSchema: string;
}

export interface PricingFormulaGeneratedBroadcastEvent
  extends BaseSalesAssistantBuilderBroadcastEvent {
  type: BroadcastSalesAssistantBuilderEventType.PRICING_FORMULA_GENERATED;
  code: string;
}

export interface SchedulingFunctionGeneratedBroadcastEvent
  extends BaseSalesAssistantBuilderBroadcastEvent {
  type: BroadcastSalesAssistantBuilderEventType.SCHEDULING_FUNCTION_GENERATED;
  code: string;
}

export interface OrderValidationGeneratedBroadcastEvent
  extends BaseSalesAssistantBuilderBroadcastEvent {
  type: BroadcastSalesAssistantBuilderEventType.ORDER_VALIDATION_GENERATED;
  code: string;
}

export type BroadcastSalesAssistantBuilderEvent =
  | BuildStartedBroadcastEvent
  | BuildCompletedBroadcastEvent
  | BuildFailedBroadcastEvent
  | BuildSavedBroadcastEvent
  | SchemaGenerationStartedBroadcastEvent
  | SchemaGenerationCompletedBroadcastEvent
  | SchemaReuseDecidedBroadcastEvent
  | OfferingsSchemaGeneratedBroadcastEvent
  | OrderSchemaGeneratedBroadcastEvent
  | PricingFormulaGeneratedBroadcastEvent
  | SchedulingFunctionGeneratedBroadcastEvent
  | OrderValidationGeneratedBroadcastEvent;

// ============================================================================
// Sales Assistant Builder Broadcasting Interface
// ============================================================================

export interface ISalesAssistantBuilderBroadcastingService {
  setServer(server: unknown): void;
  broadcastBuildStarted(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    assistantName?: string,
    forceSchemaRegeneration?: boolean,
  ): void;
  broadcastBuildCompleted(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    assistantId: ObjectId,
  ): void;
  broadcastBuildFailed(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    error: string,
    assistantId?: ObjectId,
  ): void;
  broadcastBuildSaved(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    assistantId: ObjectId,
  ): void;
  broadcastSchemaGenerationStarted(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    schemas: string[],
  ): void;
  broadcastSchemaGenerationCompleted(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    result: {
      offeringsSchemaLength: number;
      orderSchemaLength: number;
      pricingFormulaLength: number;
      schedulingFunctionLength: number;
      orderValidationLength: number;
    },
  ): void;
  broadcastSchemaReuseDecided(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    shouldReuse: boolean,
    reason: string,
  ): void;
  broadcastOfferingsSchemaGenerated(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    jsonSchema: string,
    tsSchema: string,
  ): void;
  broadcastOrderSchemaGenerated(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    jsonSchema: string,
    tsSchema: string,
  ): void;
  broadcastPricingFormulaGenerated(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    code: string,
  ): void;
  broadcastSchedulingFunctionGenerated(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    code: string,
  ): void;
  broadcastOrderValidationGenerated(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    code: string,
  ): void;
}

export class NoopSalesAssistantBuilderBroadcastingService
  implements ISalesAssistantBuilderBroadcastingService
{
  private readonly logger = getLogger('NoopSalesAssistantBuilderBroadcastingService');

  setServer(_server: unknown): void {
    this.logger.debug('NoopSalesAssistantBuilderBroadcastingService: setServer called (no-op)');
  }

  broadcastBuildStarted(
    _tenantId: ObjectId,
    _businessEntityId: ObjectId,
    _assistantName?: string,
    _forceSchemaRegeneration?: boolean,
  ): void {}
  broadcastBuildCompleted(
    _tenantId: ObjectId,
    _businessEntityId: ObjectId,
    _assistantId: ObjectId,
  ): void {}
  broadcastBuildFailed(
    _tenantId: ObjectId,
    _businessEntityId: ObjectId,
    _error: string,
    _assistantId?: ObjectId,
  ): void {}
  broadcastBuildSaved(
    _tenantId: ObjectId,
    _businessEntityId: ObjectId,
    _assistantId: ObjectId,
  ): void {}
  broadcastSchemaGenerationStarted(
    _tenantId: ObjectId,
    _businessEntityId: ObjectId,
    _schemas: string[],
  ): void {}
  broadcastSchemaGenerationCompleted(
    _tenantId: ObjectId,
    _businessEntityId: ObjectId,
    _result: {
      offeringsSchemaLength: number;
      orderSchemaLength: number;
      pricingFormulaLength: number;
      schedulingFunctionLength: number;
      orderValidationLength: number;
    },
  ): void {}
  broadcastSchemaReuseDecided(
    _tenantId: ObjectId,
    _businessEntityId: ObjectId,
    _shouldReuse: boolean,
    _reason: string,
  ): void {}
  broadcastOfferingsSchemaGenerated(
    _tenantId: ObjectId,
    _businessEntityId: ObjectId,
    _jsonSchema: string,
    _tsSchema: string,
  ): void {}
  broadcastOrderSchemaGenerated(
    _tenantId: ObjectId,
    _businessEntityId: ObjectId,
    _jsonSchema: string,
    _tsSchema: string,
  ): void {}
  broadcastPricingFormulaGenerated(
    _tenantId: ObjectId,
    _businessEntityId: ObjectId,
    _code: string,
  ): void {}
  broadcastSchedulingFunctionGenerated(
    _tenantId: ObjectId,
    _businessEntityId: ObjectId,
    _code: string,
  ): void {}
  broadcastOrderValidationGenerated(
    _tenantId: ObjectId,
    _businessEntityId: ObjectId,
    _code: string,
  ): void {}
}
