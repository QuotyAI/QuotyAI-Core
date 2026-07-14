import { SalesBusinessAssistant } from '../../../schemas/assistants/sales-assistants.schema.js';
import { BusinessEntityIntegrationDoc } from '../../../collections/businesses.collections.js';
import { SalesAssistantConversationStateDoc } from '../../../collections/assistants.collections.js';
import { SchedulingTransformationResult } from '../../../collections/common.collections.js';
import { OrderValidationResult } from '../../../collections/common.collections.js';
import { QuoteResult } from '../../../collections/common.collections.js';
import { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';
import { InboxBridgeType, NativeInboxChannelType, StatelessApiChannelType, VoiceInboxChannelType, UnifiedInboxChannelType } from '../../../schemas/enums.schema.js';
import { BusinessEntityAttachmentFileDoc } from '../../../collections/businesses.collections.js';
import { NativeInboxContactDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxConversationDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxDoc } from '../../../collections/omnichannel.collections.js';
import { ChatwootWebhookPayload } from '../../../chatwoot/chatwoot-webhook.dto.js';
import { ExternalChatwootInboxBridge } from '../../../schemas/omnichannel/chatwoot.schema.js';
import { LlmConversationHistoryMessage, UnifiedConversationId } from '../../../schemas/common.schema.js';
import { BusinessEntity } from '../../../schemas/businesses/business-entities.schema.js';
import { ObjectId } from 'mongodb';

export interface IBaseChannelContext {
  channelType: UnifiedInboxChannelType;
}

export interface IBaseNativeInboxChannelContext {
  inbox?: NativeInboxDoc;
  contact?: NativeInboxContactDoc;
  conversation?: NativeInboxConversationDoc;
}

export interface IChatwootChannelContext extends IBaseChannelContext {
  channelType: InboxBridgeType.CHATWOOT;
  chatwootInboxBridge: ExternalChatwootInboxBridge;
  chatwootWebhookPayload: ChatwootWebhookPayload;
}

export interface IFacebookChannelContext extends IBaseNativeInboxChannelContext {
  channelType: NativeInboxChannelType.FACEBOOK;
  pageId: string;
  psid: string;
}

export interface ITelegramChannelContext extends IBaseNativeInboxChannelContext {
  channelType: NativeInboxChannelType.TELEGRAM;
  chatId: string;
}

export interface IStatelessApiChannelContext extends IBaseChannelContext {
  channelType: typeof StatelessApiChannelType.STATELESS_API;
  apiSessionId: string;
}

export interface IVoiceChannelContext extends IBaseNativeInboxChannelContext {
  channelType: VoiceInboxChannelType.LIVEKIT;
  voiceSessionId: string;
}

export type UnifiedChannelContext =
  | IChatwootChannelContext
  | IFacebookChannelContext
  | ITelegramChannelContext
  | IStatelessApiChannelContext
  | IVoiceChannelContext;

export interface ISkilledAgentRunContext {
  tenantId: ObjectId;
  assistant: SalesBusinessAssistant;
  businessEntity: BusinessEntity;
  integrations: BusinessEntityIntegrationDoc[];
  customerName?: string;
  conversationState?: SalesAssistantConversationStateDoc;
  extractedOrderInputForToolUse?: unknown;
  handoverOccurred: boolean;
  toolsLlmConfig: LangchainInitModelConfigDoc;
  abortSignal?: AbortSignal;
  conversationHistory?: LlmConversationHistoryMessage[];
  unifiedConversationId: UnifiedConversationId;
  channelContext: UnifiedChannelContext;
  assistantPipelineRunId?: ObjectId;
}

export interface IAttachmentSkillContext extends ISkilledAgentRunContext {
  businessAttachmentFiles?: BusinessEntityAttachmentFileDoc[];
  attachmentsInstructionsIdsToSend: string[];
}

export interface SessionStartedEventData {
  assistantId: string;
  assistantName: string;
  businessEntityId: string;
}

export interface MessageReceivedEventData {
  message: string;
  role: 'user';
}

export interface ThinkingStartedEventData {
  message: string;
}

export interface ToolCallingEventData {
  toolName: string;
  toolInput: Record<string, unknown>;
}

export interface ToolResultEventData {
  toolName: string;
  result: unknown;
  duration: number;
}

export interface MessageGeneratedEventData {
  messages: string[];
  role: 'assistant';
}

export interface AttachmentsSelectedEventData {
  attachmentInstructionIds: string[];
}

export interface StateUpdatedEventData {
  stateType: 'conversation' | 'quotation' | 'scheduling' | 'order';
  update: unknown;
}

export interface HandoverTriggeredEventData {
  reason: string;
  summary: string;
}

export interface ErrorEventData {
  code: string;
  message: string;
  details?: unknown;
}

export interface SessionEndedEventData {
  reason: 'completed' | 'error' | 'handover' | 'user_disconnect';
}

export interface StreamChunkEventData {
  chunk: string;
}

export interface CheckAvailabilityResult {
  available?: boolean;
  timeRange?: {
    start: string;
    end: string;
  };
  message?: string;
  schedulingTransformationResult?: SchedulingTransformationResult;
}

export interface ReservationResult {
  eventCreated: boolean;
  schedulingTransformationResult?: SchedulingTransformationResult;
}

export interface CompleteOrderCheckResult {
  order?: OrderValidationResult;
  pricing?: QuoteResult;
  availability?: CheckAvailabilityResult;
  canOrder: boolean;
}
