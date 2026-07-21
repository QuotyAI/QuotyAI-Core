import { injectable } from 'tsyringe';
import { ChannelInput, ChatwootChannelInput } from './channel-inputs.js';
import { BaseNativeInboxChatAdapter } from './base-native-inbox-chat.adapter.js';
import { AdapterCapabilities } from './chat-adapter.interface.js';
import { ISkilledAgentRunContext, IChatwootChannelContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import { ChatwootPrivateNoteCategory } from "../../../schemas/enums.schema.js";
import { ChatwootMessageService } from '../../omnichannel/chatwoot/chatwoot-message.service.js';
import { SendingMessageMode } from '../../../schemas/enums.schema.js';
import { InboxBridgeType } from '../../../schemas/enums.schema.js';
import { UnifiedInboxChannelType } from '../../../schemas/enums.schema.js';
import { OmnichannelMessageAttachmentsService } from '../../omnichannel/shared/omnichannel-message-attachments.service.js';
import { BusinessStorage } from '../../../storage/businesses/business-storage.js';
import { BusinessEntityAttachmentsService } from '../../businesses/business-entity-attachments.service.js';
import { ConversationStateService } from '../sales-assistant-conversation-state.service.js';
import { ChatwootConversationIdSchema, LlmConversationHistoryMessage, UnifiedConversationId } from '../../../schemas/common.schema.js';
import { BusinessEntityDoc } from '../../../collections/businesses.collections.js';
import { UnifiedNativeInboxConversationService } from '../../omnichannel/unified-native-inbox-conversation.service.js';
import { ConversationStorage } from '../../../storage/omnichannel/conversation-storage.js';
import { ObjectId } from 'mongodb';
import { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';

@injectable()
export class ChatwootChatAdapter extends BaseNativeInboxChatAdapter {
  readonly channelType: UnifiedInboxChannelType = InboxBridgeType.CHATWOOT;

  readonly capabilities: AdapterCapabilities = {
    supportsHandover: false,
    supportsSystemLog: false,
    supportsPrivateNotes: false,
    supportsStatusChange: false,
    supportsConversationState: false,
  };

  constructor(
    private readonly chatwootMessageService: ChatwootMessageService,
    omnichannelMessageAttachmentsService: OmnichannelMessageAttachmentsService,
    businessEntityAttachmentsService: BusinessEntityAttachmentsService,
    businessStorage: BusinessStorage,
    conversationStateManager: ConversationStateService,
    unifiedConversationService: UnifiedNativeInboxConversationService,
    conversationStorage: ConversationStorage,
  ) {
    super(
      omnichannelMessageAttachmentsService,
      businessEntityAttachmentsService,
      businessStorage,
      conversationStateManager,
      unifiedConversationService,
      conversationStorage,
      ChatwootChatAdapter.name
    );
  }

  getConversationId(input: ChannelInput): UnifiedConversationId {
    const cwInput = input as ChatwootChannelInput;
    return {
      channel: InboxBridgeType.CHATWOOT, 
      value: cwInput.payload.conversation?.id?.toString() || cwInput.conversationId.toString() 
    };
  }

  async buildSkilledAgentRunContext(
    tenantId: ObjectId,
    businessEntity: BusinessEntityDoc,
    environmentName: string,
    input: ChannelInput,
    llmConfig: LangchainInitModelConfigDoc,
    abortSignal: AbortSignal,
  ): Promise<ISkilledAgentRunContext> {
    const cwInput = input as ChatwootChannelInput;
    const conversationId = this.getConversationId(input);

    const conversationHistory = await this.getConversationHistory(
      tenantId,
      input
    );

    const baseContext = await this.createRunContextWithCommonFields(
      tenantId,
      businessEntity,
      environmentName,
      conversationHistory,
      llmConfig,
      abortSignal,
      conversationId
    );

    const channelContext: IChatwootChannelContext = {
      channelType: InboxBridgeType.CHATWOOT,
      chatwootInboxBridge: cwInput.chatwootInboxBridge,
      chatwootWebhookPayload: cwInput.payload,
    };

    const customerName = cwInput.payload.sender?.name;

    return {
      ...baseContext,
      customerName,
      channelContext,
    };
  }

  async getConversationHistory(
    tenantId: ObjectId,
    input: ChannelInput
  ): Promise<LlmConversationHistoryMessage[]> {
    const cwInput = input as ChatwootChannelInput;
    const conversationId = this.getConversationId(input);

    const conversationHistory = await this.chatwootMessageService.getConversationHistoryForAI(
      cwInput.chatwootInboxBridge,
      ChatwootConversationIdSchema.parse(conversationId)
    );

    return conversationHistory;
  }

  async sendResponse(
    conversationId: UnifiedConversationId,
    messages: string[],
    context: ISkilledAgentRunContext
  ): Promise<void> {
    const channelContext = context.channelContext as IChatwootChannelContext;
    const inboxBridge = channelContext.chatwootInboxBridge;

    if (!inboxBridge) {
      this.logger.error('Chatwoot inbox bridge not found in context');
      return;
    }

    const isSilentMode = this.getEffectiveSendingMessageMode(context) === SendingMessageMode.SILENT;

    for (const message of messages) {
      if (isSilentMode) {
        await this.chatwootMessageService.sendPrivateNote(
          inboxBridge,
          parseInt(conversationId.value),
          message,
          ChatwootPrivateNoteCategory.AI_SILENT_RESPONSE
        );
      } else {
        await this.chatwootMessageService.sendMessage(
          inboxBridge,
          parseInt(conversationId.value),
          message
        );
      }
    }
  }

  async storeHandoverEvent(
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    isHandedOver: boolean,
    handedOverBy?: string,
    reason?: string
  ): Promise<void> {
    const eventText = isHandedOver
      ? `Handover: Conversation handed over to human${handedOverBy ? ` by ${handedOverBy}` : ''}${reason ? `. Reason: ${reason}` : ''}`
      : `Handover: Conversation handed back to AI${handedOverBy ? ` by ${handedOverBy}` : ''}`;

    this.logger.debug(`Chatwoot handover event: ${eventText}`);
  }

  async storeSystemLog(
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    logMessage: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    this.logger.debug(`Chatwoot system log: ${logMessage}`, metadata);
  }

  async sendAttachment(
    conversationId: UnifiedConversationId,
    attachmentUrl: string,
    mimeType: string,
    context: ISkilledAgentRunContext
  ): Promise<void> {
    const channelContext = context.channelContext as IChatwootChannelContext;
    const inboxBridge = channelContext.chatwootInboxBridge;

    if (!inboxBridge) {
      this.logger.error('Chatwoot inbox bridge not found in context for attachment');
      return;
    }

    this.logger.warn(`Chatwoot attachment sending not yet implemented for ${conversationId.value}`);
  }
}
