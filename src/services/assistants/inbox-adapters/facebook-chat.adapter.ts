import { injectable } from 'tsyringe';
import { ChannelInput, FacebookChannelInput } from './channel-inputs.js';
import { BaseNativeInboxChatAdapter } from './base-native-inbox-chat.adapter.js';
import { AdapterCapabilities, IHandoverStorage, ISystemLogStorage, IPrivateNoteStorage, IStatusChangeStorage } from './chat-adapter.interface.js';
import { ISkilledAgentRunContext, IFacebookChannelContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import { BusinessEntityDoc } from '../../../collections/businesses.collections.js';
import { FacebookSdkService } from '../../omnichannel/facebook/facebook-sdk.service.js';
import { MessageDirection, NativeInboxChannelType, SenderTypeEnum, SendingMessageMode, MessageStatusEnum } from '../../../schemas/enums.schema.js';
import { UnifiedInboxChannelType } from '../../../schemas/enums.schema.js';
import { OmnichannelMessageAttachmentsService } from '../../omnichannel/shared/omnichannel-message-attachments.service.js';
import { BusinessStorage } from '../../../storage/businesses/business-storage.js';
import { BusinessEntityAttachmentsService } from '../../businesses/business-entity-attachments.service.js';
import { ConversationStateService } from '../sales-assistant-conversation-state.service.js';
import { LlmConversationHistoryMessage, UnifiedConversationId } from '../../../schemas/common.schema.js';
import { UnifiedNativeInboxConversationService } from '../../omnichannel/unified-native-inbox-conversation.service.js';
import { ConversationStorage } from '../../../storage/omnichannel/conversation-storage.js';
import { ObjectId } from 'mongodb';
import { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';

@injectable()
export class FacebookChatAdapter extends BaseNativeInboxChatAdapter implements IHandoverStorage, ISystemLogStorage, IPrivateNoteStorage, IStatusChangeStorage {
  readonly channelType: UnifiedInboxChannelType = NativeInboxChannelType.FACEBOOK;

  readonly capabilities: AdapterCapabilities = {
    supportsHandover: true,
    supportsSystemLog: true,
    supportsPrivateNotes: true,
    supportsStatusChange: true,
    supportsConversationState: false,
  };

  constructor(
    private readonly facebookSdkService: FacebookSdkService,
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
      FacebookChatAdapter.name
    );
  }

  getConversationId(input: ChannelInput): UnifiedConversationId {
    const fbInput = input as FacebookChannelInput;
    return {
      channel: NativeInboxChannelType.FACEBOOK,
      value: fbInput.conversationId.toString()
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
    const fbInput = input as FacebookChannelInput;
    const conversationId = this.getConversationId(input);

    // Perform OCR on any image attachments that don't have OCR data yet
    await this.performOcrForMissingImageAttachments(tenantId, new ObjectId(conversationId.value), llmConfig, abortSignal);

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
    

    // Load conversation and contact for channel context
    const conversation = await this.conversationStorage.getConversationById(
      new ObjectId(conversationId.value),
      tenantId
    );

    let contact = undefined;
    if (conversation?.contactId) {
      contact = await this.conversationStorage.getContactById(conversation.contactId, conversation.tenantId);
    }

    const channelContext: IFacebookChannelContext = {
      channelType: NativeInboxChannelType.FACEBOOK,
      pageId: fbInput.pageId,
      psid: fbInput.psid,
      inbox: fbInput.inbox,
      contact: contact || undefined,
      conversation: conversation || undefined,
    };

    return {
      ...baseContext,
      customerName: fbInput.senderId,
      channelContext,
    };
  }

  async getConversationHistory(
    tenantId: ObjectId,
    input: ChannelInput
  ): Promise<LlmConversationHistoryMessage[]> {
    const fbInput = input as FacebookChannelInput;
    return this.getConversationHistoryFromDatabase(tenantId, fbInput.conversationId, fbInput.message);
  }

  async sendResponse(
    conversationId: UnifiedConversationId,
    messages: string[],
    context: ISkilledAgentRunContext
  ): Promise<void> {
    const channelContext = context.channelContext as IFacebookChannelContext;
    const pageId = channelContext.pageId;
    const accessToken = channelContext.inbox?.credentials?.accessToken;
    const psid = channelContext.psid;

    if (!pageId || !accessToken || !psid) {
      this.logger.error('Facebook channel metadata not found in context');
      return;
    }

    const isSilentMode = this.getEffectiveSendingMessageMode(context) === SendingMessageMode.SILENT;

    if (isSilentMode) {
      this.logger.debug(`Silent mode: Not sending messages to Facebook`);
      return;
    }

    for (const message of messages) {
      const sendResult = await this.facebookSdkService.sendMessage(
        pageId,
        accessToken,
        psid,
        message
      );

      // Store the outgoing message in the database (even if sending failed)
      try {
        const externalId = sendResult.success && sendResult.messageId
          ? sendResult.messageId
          : `failed_${Date.now()}`;
        
        const status = sendResult.success
          ? MessageStatusEnum.SENT
          : MessageStatusEnum.FAILED;
        
        await this.unifiedNativeInboxConversationService.storeMessage(
          NativeInboxChannelType.FACEBOOK,
          {
            text: message,
            externalId,
            metadata: {
              assistantPipelineRunId: context.assistantPipelineRunId,
            },
          },
          conversationId.value,
          { id: '', type: SenderTypeEnum.AI_CHAT_AGENT },
          context.tenantId,
          channelContext.inbox?._id?.toString() ?? '',
          MessageDirection.OUTBOUND,
          status,
        );
        
        if (sendResult.success) {
          this.logger.debug(`Stored outgoing AI message ${sendResult.messageId} for conversation ${conversationId.value}`);
        } else {
          this.logger.warn(`Stored failed AI message for conversation ${conversationId.value}`);
        }
      } catch (error) {
        this.logger.error(`Failed to store outgoing AI message: ${this.getErrorMessage(error)}`);
      }
    }
  }

  async storePrivateNote(
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    inboxId: string,
    text: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    await this.storePrivateNoteInternal(conversationId, tenantId, inboxId, text, metadata);
  }

  async storeSystemLog(
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    logMessage: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    await this.storeSystemLogInternal(conversationId, tenantId, logMessage, metadata);
  }

  async storeHandoverEvent(
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    isHandedOver: boolean,
    handedOverBy?: string,
    reason?: string
  ): Promise<void> {
    await this.storeHandoverEventInternal(conversationId, tenantId, isHandedOver, handedOverBy, reason);
  }

  async storeStatusChangeEvent(
    conversationId: string,
    tenantId: ObjectId,
    inboxId: string,
    messageExternalId: string,
    oldStatus: string,
    newStatus: string,
    timestamp?: Date
  ): Promise<void> {
    await this.storeStatusChangeEventInternal(conversationId, tenantId, inboxId, messageExternalId, oldStatus, newStatus, timestamp);
  }

  async sendAttachment(
    conversationId: UnifiedConversationId,
    attachmentUrl: string,
    mimeType: string,
    context: ISkilledAgentRunContext
  ): Promise<void> {
    const channelContext = context.channelContext as IFacebookChannelContext;
    const pageId = channelContext.pageId;
    const accessToken = channelContext.inbox?.credentials?.accessToken;
    const psid = channelContext.psid;

    if (!pageId || !accessToken || !psid) {
      this.logger.error('Facebook channel metadata not found in context');
      return;
    }

    const isSilentMode = this.getEffectiveSendingMessageMode(context) === SendingMessageMode.SILENT;

    if (isSilentMode) {
      this.logger.debug(`Silent mode: Not sending attachment to Facebook`);
      return;
    }

    let sendResult: { success: boolean; messageId?: string } | undefined;

    if (mimeType.startsWith('image/')) {
      sendResult = await this.facebookSdkService.sendImage(pageId, accessToken, psid, attachmentUrl);
    } else if (mimeType.startsWith('video/')) {
      sendResult = await this.facebookSdkService.sendVideo(pageId, accessToken, psid, attachmentUrl);
    } else if (mimeType.startsWith('audio/')) {
      sendResult = await this.facebookSdkService.sendFile(pageId, accessToken, psid, attachmentUrl);
    } else {
      sendResult = await this.facebookSdkService.sendFile(pageId, accessToken, psid, attachmentUrl);
    }

    // Store the outgoing attachment message in the database
    try {
      const externalId = sendResult?.success && sendResult?.messageId
        ? sendResult.messageId
        : `failed_${Date.now()}`;
      
      const status = sendResult?.success
        ? MessageStatusEnum.SENT
        : MessageStatusEnum.FAILED;
      
      await this.unifiedNativeInboxConversationService.storeMessage(
        NativeInboxChannelType.FACEBOOK,
        {
          text: undefined,
          attachments: [{
            url: attachmentUrl,
            mimeType,
          }],
          externalId,
          metadata: {
            assistantPipelineRunId: context.assistantPipelineRunId,
          },
        },
        conversationId.value,
        { id: '', type: SenderTypeEnum.AI_CHAT_AGENT },
        context.tenantId,
        channelContext.inbox?._id?.toString() ?? '',
        MessageDirection.OUTBOUND,
        status,
      );
      
      if (sendResult?.success) {
        this.logger.debug(`Stored outgoing AI attachment ${sendResult.messageId} for conversation ${conversationId.value}`);
      } else {
        this.logger.warn(`Stored failed AI attachment for conversation ${conversationId.value}`);
      }
    } catch (error) {
      this.logger.error(`Failed to store outgoing AI attachment: ${this.getErrorMessage(error)}`);
    }
  }
}
