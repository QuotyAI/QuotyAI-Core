import { ISkilledAgentRunContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import { UnifiedInboxChannelType } from '../../../schemas/enums.schema.js';
import { ChannelInput } from './channel-inputs.js';
import { LlmConversationHistoryMessage, UnifiedConversationId } from '../../../schemas/common.schema.js';
import { SalesAssistantConversationState } from '../../../schemas/assistants/sales-assistants.schema.js';
import { ObjectId } from 'mongodb';
import { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';
import { BusinessEntityDoc } from '../../../collections/businesses.collections.js';

export interface AdapterCapabilities {
  supportsHandover: boolean;
  supportsSystemLog: boolean;
  supportsPrivateNotes: boolean;
  supportsStatusChange: boolean;
  supportsConversationState: boolean;
}

export interface IChatAdapter {
  readonly channelType: UnifiedInboxChannelType;
  readonly capabilities: AdapterCapabilities;

  getConversationId(input: ChannelInput): UnifiedConversationId;

  getConversationHistory(
    tenantId: ObjectId,
    input: ChannelInput
  ): Promise<LlmConversationHistoryMessage[]>;

  sendResponse(
    conversationId: UnifiedConversationId,
    messages: string[],
    context: ISkilledAgentRunContext
  ): Promise<void>;

  sendAttachment(
    conversationId: UnifiedConversationId,
    attachmentUrl: string,
    mimeType: string,
    context: ISkilledAgentRunContext
  ): Promise<void>;

  buildSkilledAgentRunContext(
    tenantId: ObjectId,
    businessEntity: BusinessEntityDoc,
    environmentName: string,
    input: ChannelInput,
    llmConfig: LangchainInitModelConfigDoc,
    abortSignal: AbortSignal
  ): Promise<ISkilledAgentRunContext>;
}

export interface IHandoverStorage {
  storeHandoverEvent(
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    isHandedOver: boolean,
    handedOverBy?: string,
    reason?: string
  ): Promise<void>;
}

export interface ISystemLogStorage {
  storeSystemLog(
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    logMessage: string,
    metadata?: Record<string, unknown>
  ): Promise<void>;
}

export interface IPrivateNoteStorage {
  storePrivateNote(
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    inboxId: string,
    text: string,
    metadata?: Record<string, unknown>
  ): Promise<void>;
}

export interface IStatusChangeStorage {
  storeStatusChangeEvent(
    conversationId: string,
    tenantId: ObjectId,
    inboxId: string,
    messageExternalId: string,
    oldStatus: string,
    newStatus: string,
    timestamp?: Date
  ): Promise<void>;
}

export interface IConversationStateAdapter {
  getConversationState(input: ChannelInput): SalesAssistantConversationState | undefined;
}

export function hasHandoverStorage(adapter: IChatAdapter): adapter is IChatAdapter & IHandoverStorage {
  return adapter.capabilities.supportsHandover;
}

export function hasSystemLogStorage(adapter: IChatAdapter): adapter is IChatAdapter & ISystemLogStorage {
  return adapter.capabilities.supportsSystemLog;
}

export function hasPrivateNoteStorage(adapter: IChatAdapter): adapter is IChatAdapter & IPrivateNoteStorage {
  return adapter.capabilities.supportsPrivateNotes;
}

export function hasStatusChangeStorage(adapter: IChatAdapter): adapter is IChatAdapter & IStatusChangeStorage {
  return adapter.capabilities.supportsStatusChange;
}

export function hasConversationState(adapter: IChatAdapter): adapter is IChatAdapter & IConversationStateAdapter {
  return adapter.capabilities.supportsConversationState;
}
