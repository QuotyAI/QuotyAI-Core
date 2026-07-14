import { NativeInboxDoc } from '../../../collections/omnichannel.collections.js';
import { ChatwootWebhookPayload } from '../../../chatwoot/chatwoot-webhook.dto.js';
import { ExternalChatwootInboxBridge } from '../../../schemas/omnichannel/chatwoot.schema.js';
import { ObjectId } from 'mongodb';
import { SalesAssistantConversationState } from '../../../schemas/assistants/sales-assistants.schema.js';
import { LlmConversationHistoryMessage } from '../../../schemas/common.schema.js';

export interface ChannelAttachment {
  url: string;
  mimeType?: string;
  filename?: string;
  size?: number;
}

export interface StatelessApiChannelInput {
  tenantId: ObjectId;
  conversationId: ObjectId;
  message: string;
  customerName?: string;
  customerId?: string;
  responseFormat?: string;
  conversationState?: SalesAssistantConversationState;
  conversationHistory?: LlmConversationHistoryMessage[];
  attachments?: ChannelAttachment[];
}

export interface TelegramChannelInput {
  tenantId: ObjectId;
  conversationId: ObjectId;
  message: string;
  chatId: string;
  senderId: string;
  inbox: NativeInboxDoc;
  inboxId: ObjectId;
}

export interface FacebookChannelInput {
  tenantId: ObjectId;
  conversationId: ObjectId;
  message: string;
  pageId: string;
  psid: string;
  senderId: string;
  inbox: NativeInboxDoc;
  inboxId: ObjectId;
}

export interface ChatwootAttachment {
  id: number;
  file_type: string;
  url: string;
}

export interface ChatwootChannelInput {
  tenantId: ObjectId;
  conversationId: number;
  message: string;
  payload: ChatwootWebhookPayload;
  chatwootInboxBridge: ExternalChatwootInboxBridge;
  attachments?: ChatwootAttachment[];
}

export type ChannelInput =
  | StatelessApiChannelInput
  | TelegramChannelInput
  | FacebookChannelInput
  | ChatwootChannelInput;
