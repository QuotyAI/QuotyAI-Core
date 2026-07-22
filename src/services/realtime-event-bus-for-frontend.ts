/**
 * Realtime Event Bus for Frontend
 *
 * Type-safe in-process pub/sub mechanism that broadcasts backend state changes
 * to connected frontend clients via Socket.IO.
 *
 * Flow:
 *   Producers (change-stream-watcher, conversation services, FB/TG workflows)
 *     → eventBus.emit('message:new', data)
 *       → socketio.adapter.ts listens via eventBus.on()
 *         → Socket.IO emit to frontend rooms
 *
 * Event categories:
 *   - Conversation lifecycle: created, updated, deleted
 *   - New messages: from Telegram, Facebook, Chatwoot, playground
 *   - Business entity changes: created, updated (via MongoDB change streams)
 *   - Tenant lifecycle: created (via MongoDB change streams)
 */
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

// ── Business Events ──────────────────────────────────────

export interface BusinessCreatedEvent {
  businessEntityId: ObjectId;
  tenantId: ObjectId;
}

export interface BusinessUpdatedEvent {
  businessEntityId: ObjectId;
  tenantId: ObjectId;
}

// ── Tenant Events ────────────────────────────────────────

export interface TenantCreatedEvent {
  tenantId: ObjectId;
}

// ── Core Event Map ───────────────────────────────────────

export interface CoreEvents {
  'conversation:created': ConversationCreatedEvent;
  'conversation:updated': ConversationUpdatedEvent;
  'conversation:deleted': ConversationDeletedEvent;
  'message:new': MessageNewEvent;
  'business:created': BusinessCreatedEvent;
  'business:updated': BusinessUpdatedEvent;
  'tenant:created': TenantCreatedEvent;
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
