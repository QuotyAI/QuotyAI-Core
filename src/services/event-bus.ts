import { EventEmitter } from 'events';
import { ObjectId } from 'mongodb';

// ── Conversation Events ──────────────────────────────────

export interface ConversationCreatedEvent {
  conversationId: ObjectId;
  tenantId: ObjectId;
}

export interface ConversationUpdatedEvent {
  conversationId: ObjectId;
  tenantId: ObjectId;
}

export interface ConversationDeletedEvent {
  conversationId: ObjectId;
  tenantId: ObjectId;
}

export interface MessageNewEvent {
  messageId: ObjectId;
  conversationId: ObjectId;
  inboxId: ObjectId;
  tenantId: ObjectId;
  channel: string;
}

// ── Contact Events ───────────────────────────────────────

export interface ContactCreatedEvent {
  contactId: ObjectId;
  tenantId: ObjectId;
}

export interface ContactUpdatedEvent {
  contactId: ObjectId;
  tenantId: ObjectId;
}

// ── Assistant Events ─────────────────────────────────────

export interface AssistantCreatedEvent {
  salesAssistantId: ObjectId;
  tenantId: ObjectId;
}

export interface AssistantUpdatedEvent {
  salesAssistantId: ObjectId;
  tenantId: ObjectId;
}

export interface AssistantActivatedEvent {
  salesAssistantId: ObjectId;
  tenantId: ObjectId;
}

export interface AssistantDeactivatedEvent {
  salesAssistantId: ObjectId;
  tenantId: ObjectId;
}

// ── Build Pipeline Events ────────────────────────────────

export interface AssistantBuildStartedEvent {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  assistantName?: string;
  forceSchemaRegeneration?: boolean;
}

export interface AssistantBuildCompletedEvent {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  salesAssistantId: ObjectId;
}

export interface AssistantBuildFailedEvent {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  error: string;
  salesAssistantId?: ObjectId;
}

export interface AssistantBuildSavedEvent {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  salesAssistantId: ObjectId;
}

export interface AssistantSchemaGenerationStartedEvent {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  schemas: string[];
}

export interface AssistantSchemaGenerationCompletedEvent {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  offeringsSchemaLength: number;
  orderSchemaLength: number;
  pricingFormulaLength: number;
  schedulingFunctionLength: number;
  orderValidationLength: number;
}

export interface AssistantSchemaReuseDecidedEvent {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  shouldReuse: boolean;
  reason: string;
}

export interface AssistantOfferingsSchemaGeneratedEvent {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  jsonSchema: string;
  tsSchema: string;
}

export interface AssistantOrderSchemaGeneratedEvent {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  jsonSchema: string;
  tsSchema: string;
}

export interface AssistantPricingFormulaGeneratedEvent {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  code: string;
}

export interface AssistantSchedulingFunctionGeneratedEvent {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  code: string;
}

export interface AssistantOrderValidationGeneratedEvent {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  code: string;
}

// ── Business Events ──────────────────────────────────────

export interface BusinessCreatedEvent {
  businessEntityId: ObjectId;
  tenantId: ObjectId;
}

export interface BusinessUpdatedEvent {
  businessEntityId: ObjectId;
  tenantId: ObjectId;
}

export interface BusinessDeletedEvent {
  businessEntityId: ObjectId;
  tenantId: ObjectId;
}

// ── Tenant Events ────────────────────────────────────────

export interface TenantCreatedEvent {
  tenantId: ObjectId;
}

export interface TenantUpdatedEvent {
  tenantId: ObjectId;
}

// ── Integration Events ───────────────────────────────────

export interface IntegrationCreatedEvent {
  integrationId: ObjectId;
  businessEntityId: ObjectId;
  tenantId: ObjectId;
  integrationType: string;
}

// ── Core Event Map ───────────────────────────────────────

export interface CoreEvents {
  'conversation:created': ConversationCreatedEvent;
  'conversation:updated': ConversationUpdatedEvent;
  'conversation:deleted': ConversationDeletedEvent;
  'message:new': MessageNewEvent;
  'contact:created': ContactCreatedEvent;
  'contact:updated': ContactUpdatedEvent;
  'assistant:created': AssistantCreatedEvent;
  'assistant:updated': AssistantUpdatedEvent;
  'assistant:activated': AssistantActivatedEvent;
  'assistant:deactivated': AssistantDeactivatedEvent;
  'assistant:build:started': AssistantBuildStartedEvent;
  'assistant:build:completed': AssistantBuildCompletedEvent;
  'assistant:build:failed': AssistantBuildFailedEvent;
  'assistant:build:saved': AssistantBuildSavedEvent;
  'assistant:schema:generation:started': AssistantSchemaGenerationStartedEvent;
  'assistant:schema:generation:completed': AssistantSchemaGenerationCompletedEvent;
  'assistant:schema:reuse:decided': AssistantSchemaReuseDecidedEvent;
  'assistant:offerings:schema:generated': AssistantOfferingsSchemaGeneratedEvent;
  'assistant:order:schema:generated': AssistantOrderSchemaGeneratedEvent;
  'assistant:pricing:formula:generated': AssistantPricingFormulaGeneratedEvent;
  'assistant:scheduling:function:generated': AssistantSchedulingFunctionGeneratedEvent;
  'assistant:order:validation:generated': AssistantOrderValidationGeneratedEvent;
  'business:created': BusinessCreatedEvent;
  'business:updated': BusinessUpdatedEvent;
  'business:deleted': BusinessDeletedEvent;
  'tenant:created': TenantCreatedEvent;
  'tenant:updated': TenantUpdatedEvent;
  'integration:created': IntegrationCreatedEvent;
}

// ── Typed Event Bus ──────────────────────────────────────

class TypedEventBus extends EventEmitter {
  emit<K extends keyof CoreEvents>(event: K, data: CoreEvents[K]): boolean {
    return super.emit(event, data);
  }

  on<K extends keyof CoreEvents>(event: K, listener: (data: CoreEvents[K]) => void): this {
    return super.on(event, listener);
  }

  once<K extends keyof CoreEvents>(event: K, listener: (data: CoreEvents[K]) => void): this {
    return super.once(event, listener);
  }

  off<K extends keyof CoreEvents>(event: K, listener: (data: CoreEvents[K]) => void): this {
    return super.off(event, listener);
  }
}

export const eventBus = new TypedEventBus();
