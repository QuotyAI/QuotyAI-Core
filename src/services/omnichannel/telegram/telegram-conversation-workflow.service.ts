import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { ConversationStorage } from '../../../storage/omnichannel/conversation-storage.js';
import { TelegramChannelLifecycleService } from './telegram-channel-lifecycle.service.js';
import { TelegramSdkService } from './telegram-sdk.service.js';
import { UnifiedChatbotService } from '../../assistants/unified-sales-assistant-chatbot.service.js';
import { TelegramChannelInput } from '../../assistants/inbox-adapters/channel-inputs.js';
import { eventBus } from '../../realtime-event-bus-for-frontend.js';
import { OmnichannelMessageAttachmentsService, RawAttachment, NativeInboxMessageAttachment } from '../shared/omnichannel-message-attachments.service.js';
import { BusinessCodeBaseEnvironmentName } from '../../../schemas/enums.schema.js';
import {
  SendTelegramMessageResult,
  TelegramWebhookMessage,
  TelegramUser,
} from '../../../schemas/omnichannel/telegram.schema.js';
import { NativeInboxTelegramMessageDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageImageAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxContactDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxConversationDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxContactSource } from '../../../schemas/enums.schema.js';
import { UnifiedNativeInboxConversationService } from '../unified-native-inbox-conversation.service.js';
import { MessageDirection, NativeInboxChannelType, SenderTypeEnum, InternalMessageType, MessageStatusEnum, LLMProcessType } from '../../../schemas/enums.schema.js';
import { ProcessIncomingMessageResult, ContactProfileUpdate, OutgoingMessageContent, NativeInboxConversationSchema, parseConversationReplyActor } from '../../../schemas/omnichannel/native-inbox-common.schema.js';
import { isAiEnabledForConversation } from '../../../utils/omnichannel.util.js';
import { LlmConfigService } from '../../../services/llm-config.service.js';

@injectable()
export class TelegramConversationWorkflowService {
  private readonly logger = getLogger(TelegramConversationWorkflowService.name);

  constructor(
    private readonly conversationStorage: ConversationStorage,
    private readonly unifiedConversationService: UnifiedNativeInboxConversationService,
    private readonly channelLifecycleService: TelegramChannelLifecycleService,
    private readonly sdkService: TelegramSdkService,
    private readonly attachmentService: OmnichannelMessageAttachmentsService,
    private readonly chatbotService: UnifiedChatbotService,
    private readonly llmConfigService: LlmConfigService
  ) { }

  async processIncomingMessage(
    chatId: string,
    message: TelegramWebhookMessage,
    tenantId: ObjectId,
    updateId?: number,
  ): Promise<ProcessIncomingMessageResult> {
    this.logger.debug(`processIncomingMessage START, chatId: ${chatId}`);
    this.logger.info(`Processing incoming message from chat ${chatId}: ${message.text || '[attachment]'}`);

    try {
      const inbox = await this.findInboxForChat(chatId, tenantId);
      if (!inbox) {
        this.logger.warn(`No inbox found for chat: ${chatId}`);
        return { success: false };
      }

      const contact = await this.findOrCreateContact(
        chatId,
        message.chat.type,
        message.from,
        tenantId,
      );

      const conversation = await this.unifiedConversationService.findOrCreateConversation(
        NativeInboxChannelType.TELEGRAM,
        chatId,
        inbox._id.toString(),
        tenantId,
        chatId,
      );

      const rawAttachments = await this.extractRawAttachments(message, inbox.credentials?.botToken);
      const attachments = await this.processAttachmentsWithLlmConfig(
        rawAttachments,
        tenantId,
        conversation._id.toString(),
        inbox._id.toString(),
      );

      const createdMessage = await this.unifiedConversationService.storeMessage(
        NativeInboxChannelType.TELEGRAM,
        {
          text: message.text || message.caption,
          attachments,
          externalId: message.message_id.toString(),
        },
        conversation._id.toString(),
        { id: contact._id.toString(), type: SenderTypeEnum.CONTACT },
        tenantId,
        inbox._id.toString(),
        MessageDirection.INBOUND,
        MessageStatusEnum.PENDING,
      ) as NativeInboxTelegramMessageDoc;

      this.logger.info(`Stored message ${message.message_id} for conversation ${conversation._id}`);
      eventBus.emit('message:new', {
        messageId: createdMessage._id instanceof ObjectId ? createdMessage._id : new ObjectId(createdMessage._id as string),
        conversationId: conversation._id,
        inboxId: inbox._id,
        tenantId,
        channel: NativeInboxChannelType.TELEGRAM,
      });

      if (isAiEnabledForConversation(conversation)) {
        await this.triggerAiResponse(conversation, inbox, message, chatId, tenantId, attachments);
      }

      return {
        success: true,
        conversation: NativeInboxConversationSchema.parse({
          ...conversation,
          contact: contact,
          replyActor: parseConversationReplyActor(conversation.aiReplyAssistantAssignment)
        }),
        contact,
        messageId: message.message_id,
      };
    } catch (error) {
      this.logger.error('processIncomingMessage ERROR {*}', { error });
      return { success: false };
    }
  }

  async processEditedMessage(
    message: TelegramWebhookMessage,
    tenantId: ObjectId,
  ): Promise<boolean> {
    this.logger.info(`Processing edited message ${message.message_id} from chat ${message.chat.id}`);

    try {
      const existingMessage = await this.conversationStorage.findMessageByExternalId(
        NativeInboxChannelType.TELEGRAM,
        message.message_id.toString(),
        tenantId,
      );

      if (existingMessage) {
        await this.addEventToMessage(
          message.message_id.toString(),
          tenantId,
          'message_edited',
          {
            previousText: existingMessage.text,
            newText: message.text || message.caption,
            editedAt: new Date(),
          }
        );

        await this.conversationStorage.updateMessageById(
          NativeInboxChannelType.TELEGRAM,
          existingMessage._id.toString(),
          tenantId,
          { text: message.text || message.caption } as any,
        );
        this.logger.info(`Updated edited message ${message.message_id}`);
        return true;
      } else {
        this.logger.warn(`Message ${message.message_id} not found for editing`);
        return false;
      }
    } catch (error) {
      this.logger.error('Error processing edited message {*}', { error });
      return false;
    }
  }

  async findInboxForChat(chatId: string, tenantId: ObjectId): Promise<NativeInboxDoc | null> {
    this.logger.debug(`findInboxForChat called, chatId: ${chatId}, tenantId: ${tenantId}`);

    const conversation = await this.conversationStorage.getConversationByExternalId(
      new ObjectId(tenantId),
      NativeInboxChannelType.TELEGRAM,
      chatId,
    );

    if (conversation) {
      const inbox = await this.channelLifecycleService.getInboxById(conversation.inboxId.toString(), tenantId);
      if (inbox) {
        return inbox;
      }
    }

    const inboxes = await this.channelLifecycleService.getInboxesByTenantId(tenantId);
    return inboxes.length > 0 ? inboxes[0] : null;
  }

  async updateMessageStatus(
    externalId: string,
    tenantId: ObjectId,
    status: MessageStatusEnum,
    timestamp?: Date,
  ): Promise<void> {
    const eventData: Record<string, unknown> = {};
    if (status === MessageStatusEnum.DELIVERED && timestamp) {
      eventData.deliveredAt = timestamp;
    } else if (status === MessageStatusEnum.READ && timestamp) {
      eventData.readAt = timestamp;
    }

    await this.conversationStorage.updateMessageStatusWithEvent(
      NativeInboxChannelType.TELEGRAM,
      externalId,
      tenantId,
      status,
      status === MessageStatusEnum.DELIVERED ? 'delivery' : 'read',
      eventData,
      timestamp,
    );
  }

  async addEventToMessage(
    externalId: string,
    tenantId: ObjectId,
    eventType: string,
    eventData: Record<string, unknown>,
    messageId?: number,
  ): Promise<boolean> {
    return this.conversationStorage.addEventToMessage(
      NativeInboxChannelType.TELEGRAM,
      externalId,
      tenantId,
      eventType,
      eventData,
      messageId,
    );
  }

  async updateMessageStatusWithEvent(
    externalId: string,
    tenantId: ObjectId,
    status: MessageStatusEnum,
    eventType: string,
    eventData: Record<string, unknown>,
    timestamp?: Date,
  ): Promise<boolean> {
    return this.conversationStorage.updateMessageStatusWithEvent(
      NativeInboxChannelType.TELEGRAM,
      externalId,
      tenantId,
      status,
      eventType,
      eventData,
      timestamp,
    );
  }

  async findOrCreateContact(
    chatId: string,
    chatType: string,
    userInfo: TelegramUser,
    tenantId: ObjectId,
  ): Promise<NativeInboxContactDoc> {
    const existing = await this.conversationStorage.findContactByChannelIdentifier(tenantId, NativeInboxChannelType.TELEGRAM, chatId);

    if (existing) {
      const updateData: Partial<NativeInboxContactDoc> = {
        lastActivityAt: new Date(),
      };

      const displayName = this.buildDisplayName(userInfo);
      if (displayName && (!existing.name || existing.name === 'Unknown')) {
        updateData.name = displayName;
      }

      if (userInfo.username) {
        const channelIdentifier = existing.channelIdentifiers.find(
          (c) => c.channel === NativeInboxChannelType.TELEGRAM,
        );
        if (channelIdentifier && !channelIdentifier.username) {
          channelIdentifier.username = userInfo.username;
          updateData.channelIdentifiers = existing.channelIdentifiers;
        }
      }

      if (userInfo.language_code) {
        const existingCustomAttributes = existing.customAttributes || {};
        if (!existingCustomAttributes.telegramLanguageCode) {
          updateData.customAttributes = {
            ...existingCustomAttributes,
            telegramLanguageCode: userInfo.language_code,
          };
        }
      }

      if (Object.keys(updateData).length > 1 || updateData.lastActivityAt) {
        await this.conversationStorage.updateContactByChannelIdentifier(tenantId, NativeInboxChannelType.TELEGRAM, chatId, updateData);
      }

      return { ...existing, ...updateData };
    }

    const displayName = this.buildDisplayName(userInfo);
    const customAttributes: Record<string, unknown> = {};

    if (userInfo.language_code) {
      customAttributes.telegramLanguageCode = userInfo.language_code;
    }

    return this.conversationStorage.createContact(tenantId, {
      tenantId: new ObjectId(tenantId),
      name: displayName,
      channelIdentifiers: [
        {
          channel: NativeInboxChannelType.TELEGRAM,
          identifier: chatId,
          username: userInfo.username,
        },
      ],
      source: NativeInboxContactSource.CHANNEL,
      customAttributes: Object.keys(customAttributes).length > 0 ? customAttributes : undefined,
      lastActivityAt: new Date(),
    });
  }

  async updateContactProfile(
    chatId: string,
    tenantId: ObjectId,
    profile: ContactProfileUpdate,
  ): Promise<void> {
    const updateData: Partial<NativeInboxContactDoc> = {
      updatedAt: new Date(),
    };

    if (profile.name !== undefined) {
      updateData.name = profile.name;
    }
    if (profile.avatarUrl !== undefined) {
      updateData.avatarUrl = profile.avatarUrl;
    }
    if (profile.email !== undefined) {
      updateData.email = profile.email;
    }
    if (profile.phone !== undefined) {
      updateData.phone = profile.phone;
    }

    if (profile.username !== undefined) {
      const contact = await this.conversationStorage.findContactByChannelIdentifier(tenantId, NativeInboxChannelType.TELEGRAM, chatId);
      if (contact) {
        const channelIdentifiers = contact.channelIdentifiers.map((ci) => {
          if (ci.channel === NativeInboxChannelType.TELEGRAM) {
            return { ...ci, username: profile.username };
          }
          return ci;
        });
        updateData.channelIdentifiers = channelIdentifiers;
      }
    }

    await this.conversationStorage.updateContactByChannelIdentifier(tenantId, NativeInboxChannelType.TELEGRAM, chatId, updateData);
  }

  async sendHumanAgentMessage(
    inboxId: string,
    conversationId: string,
    tenantId: ObjectId,
    senderId: string,
    message: OutgoingMessageContent,
  ): Promise<SendTelegramMessageResult> {
    const conversation = await this.conversationStorage.getConversationByIdWithInboxCheck(
      new ObjectId(conversationId),
      new ObjectId(tenantId),
      new ObjectId(inboxId),
    );

    if (!conversation) {
      throw new Error('Conversation not found');
    }

    const contact = await this.conversationStorage.getContactById(conversation.contactId, tenantId);

    if (!contact) {
      throw new Error('Contact not found');
    }

    const chatId = contact.channelIdentifiers.find(
      (c) => c.channel === NativeInboxChannelType.TELEGRAM,
    )?.identifier;

    if (!chatId) {
      throw new Error('Contact has no Telegram chat ID');
    }

    const inbox = await this.channelLifecycleService.getInboxById(inboxId, tenantId);
    if (!inbox?.credentials?.botToken) {
      throw new Error('Inbox credentials not configured');
    }

    let sendResult: SendTelegramMessageResult;

    if (message.attachmentUrl) {
      switch (message.attachmentType) {
        case 'image':
          sendResult = await this.sdkService.sendPhoto(
            inbox.credentials.botToken,
            chatId,
            message.attachmentUrl,
            message.text,
            {
              replyToMessageId: message.replyToMessageId ? Number(message.replyToMessageId) : undefined,
              parseMode: message.parseMode,
            },
          );
          break;
        case 'video':
          sendResult = await this.sdkService.sendVideo(
            inbox.credentials.botToken,
            chatId,
            message.attachmentUrl,
            message.text,
            {
              replyToMessageId: message.replyToMessageId ? Number(message.replyToMessageId) : undefined,
              parseMode: message.parseMode,
            },
          );
          break;
        default:
          sendResult = await this.sdkService.sendDocument(
            inbox.credentials.botToken,
            chatId,
            message.attachmentUrl,
            message.text,
            {
              replyToMessageId: message.replyToMessageId ? Number(message.replyToMessageId) : undefined,
              parseMode: message.parseMode,
            },
          );
      }
    } else {
      sendResult = await this.sdkService.sendMessage(
        inbox.credentials.botToken,
        chatId,
        message.text || '',
        {
          replyToMessageId: message.replyToMessageId ? Number(message.replyToMessageId) : undefined,
          parseMode: message.parseMode,
          disableWebPagePreview: message.disableWebPagePreview,
        },
      );
    }

    if (!sendResult.success) {
      return sendResult;
    }

    const attachments = message.attachmentUrl
      ? [
        {
          url: message.attachmentUrl,
          mimeType: message.attachmentType,
        } as NativeInboxMessageImageAttachmentDoc,
      ]
      : undefined;

    await this.unifiedConversationService.storeMessage(
      NativeInboxChannelType.TELEGRAM,
      {
        text: message.text,
        attachments,
        externalId: sendResult.messageId?.toString(),
      },
      conversationId,
      { id: senderId, type: SenderTypeEnum.HUMAN_AGENT },
      tenantId,
      inboxId,
      MessageDirection.OUTBOUND,
      MessageStatusEnum.SENT,
    );

    return sendResult;
  }

  async updateMessageStatusByMessageId(
    messageId: number,
    tenantId: ObjectId,
    status: MessageStatusEnum,
    timestamp?: Date,
  ): Promise<void> {
    await this.updateMessageStatus(messageId.toString(), tenantId, status, timestamp);
  }

  async getContactByChatId(
    chatId: string,
    tenantId: ObjectId,
  ): Promise<NativeInboxContactDoc | null> {
    return this.conversationStorage.findContactByChannelIdentifier(tenantId, NativeInboxChannelType.TELEGRAM, chatId);
  }

  async getConversationByExternalId(
    externalId: string,
    inboxId: string,
    tenantId: ObjectId,
  ): Promise<NativeInboxConversationDoc | null> {
    return this.conversationStorage.getConversationByExternalIdAndInbox(
      new ObjectId(tenantId),
      new ObjectId(inboxId),
      externalId,
    );
  }

  private async extractRawAttachments(message: TelegramWebhookMessage, botToken?: string): Promise<RawAttachment[]> {
    const attachments: RawAttachment[] = [];

    if (message.photo && message.photo.length > 0) {
      const photo = message.photo[message.photo.length - 1];
      const fileUrl = await this.resolveFileUrl(photo.file_id, botToken);
      if (fileUrl) {
        attachments.push({
          url: fileUrl,
          type: 'image',
          mimeType: 'image/jpeg',
        });
      }
    }

    if (message.document) {
      const fileUrl = await this.resolveFileUrl(message.document.file_id, botToken);
      if (fileUrl) {
        attachments.push({
          url: fileUrl,
          type: 'file',
          filename: message.document.file_name,
          mimeType: message.document.mime_type,
        });
      }
    }

    if (message.video) {
      const fileUrl = await this.resolveFileUrl(message.video.file_id, botToken);
      if (fileUrl) {
        attachments.push({
          url: fileUrl,
          type: 'video',
          mimeType: 'video/mp4',
          metadata: {
            duration: message.video.duration,
            width: message.video.width,
            height: message.video.height,
          },
        });
      }
    }

    if (message.audio) {
      const fileUrl = await this.resolveFileUrl(message.audio.file_id, botToken);
      if (fileUrl) {
        attachments.push({
          url: fileUrl,
          type: 'audio',
          mimeType: 'audio/mpeg',
          metadata: {
            duration: message.audio.duration,
            performer: message.audio.performer,
            title: message.audio.title,
          },
        });
      }
    }

    if (message.voice) {
      const fileUrl = await this.resolveFileUrl(message.voice.file_id, botToken);
      if (fileUrl) {
        attachments.push({
          url: fileUrl,
          type: 'voice',
          mimeType: 'audio/ogg',
          metadata: {
            duration: message.voice.duration,
          },
        });
      }
    }

    if (message.sticker) {
      const fileUrl = await this.resolveFileUrl(message.sticker.file_id, botToken);
      if (fileUrl) {
        attachments.push({
          url: fileUrl,
          type: 'file',
          mimeType: message.sticker.is_video ? 'video/webm' : message.sticker.is_animated ? 'application/x-tgsticker' : 'image/webp',
        });
      }
    }

    if (message.location) {
      attachments.push({
        url: `https://maps.google.com/?q=${message.location.latitude},${message.location.longitude}`,
        type: 'location',
        mimeType: 'application/vnd.telegram.location',
        metadata: {
          latitude: message.location.latitude,
          longitude: message.location.longitude,
        },
      });
    }

    if (message.contact) {
      attachments.push({
        url: `tel:${message.contact.phone_number}`,
        type: 'contact',
        mimeType: 'application/vnd.telegram.contact',
        filename: `${message.contact.first_name} ${message.contact.last_name || ''}`.trim(),
      });
    }

    return attachments;
  }

  /**
   * Resolve file URL from Telegram file_id
   * First calls getFile to get the file_path, then constructs the download URL
   */
  private async resolveFileUrl(fileId: string, botToken?: string): Promise<string | null> {
    if (!botToken) {
      this.logger.warn('Bot token not available for file download');
      return null;
    }

    try {
      const fileInfo = await this.sdkService.getFile(botToken, fileId);
      if (!fileInfo?.file_path) {
        this.logger.warn(`Could not get file_path for file_id: ${fileId}`);
        return null;
      }

      return this.sdkService.getFileDownloadUrl(botToken, fileInfo.file_path);
    } catch (error) {
      this.logger.error('Error resolving file URL {*}', { error, fileId });
      return null;
    }
  }

  private async triggerAiResponse(
    conversation: NativeInboxConversationDoc,
    inbox: NativeInboxDoc,
    message: TelegramWebhookMessage,
    chatId: string,
    tenantId: ObjectId,
    attachments: NativeInboxMessageAttachment[],
  ): Promise<void> {
    this.logger.debug('Triggering AI for message...');
    const abortController = new AbortController();

    const channelInput: TelegramChannelInput = {
      tenantId,
      conversationId: conversation._id,
      message: message.text || message.caption || '',
      chatId,
      senderId: chatId,
      inbox,
      inboxId: inbox._id
    };

    try {
      await this.chatbotService.processIncomingMessage(
        NativeInboxChannelType.TELEGRAM,
        tenantId,
        new ObjectId(conversation.aiReplyAssistantAssignment!.businessEntityId),
        conversation.aiReplyAssistantAssignment!.environmentName || BusinessCodeBaseEnvironmentName.LIVE,
        channelInput,
        abortController.signal,
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      await this.unifiedConversationService.storeInternalMessage(
        NativeInboxChannelType.TELEGRAM,
        conversation._id,
        tenantId,
        inbox._id,
        { id: 'system', type: SenderTypeEnum.SYSTEM },
        `AI assistant failed to generate response: ${errorMessage}`,
        InternalMessageType.ALERT,
        { error: errorMessage, timestamp: new Date() }
      );
      throw error;
    }
  }

  private buildDisplayName(userInfo: TelegramUser): string {
    if (userInfo.first_name && userInfo.last_name) {
      return `${userInfo.first_name} ${userInfo.last_name}`;
    }
    if (userInfo.first_name) {
      return userInfo.first_name;
    }
    if (userInfo.username) {
      return `@${userInfo.username}`;
    }
    return 'Unknown';
  }

  private async processAttachmentsWithLlmConfig(
    rawAttachments: RawAttachment[],
    tenantId: ObjectId,
    conversationId?: string,
    inboxId?: string,
  ): Promise<NativeInboxMessageAttachment[]> {
    if (rawAttachments.length > 0) {
      const llmConfig = await this.llmConfigService.resolve({
        processType: LLMProcessType.CHAT_AGENT,
        tenantId,
        context: {
          conversationId,
          inboxId,
        },
      });
      const abortController = new AbortController();
      return await this.attachmentService.processAttachments(rawAttachments, tenantId, llmConfig, abortController.signal);
    }
    return [];
  }
}
