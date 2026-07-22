import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { ConversationStorage } from '../../storage/omnichannel/conversation-storage.js';
import { ConversationAiAssignment, MessageSender, MessageContentSchema, NativeInboxMessageMetadataSchema } from '../../schemas/omnichannel/native-inbox-common.schema.js';
import { MessageDirection, NativeInboxChannelType, AssistantRole, InternalMessageType, MessageStatusEnum } from '../../schemas/enums.schema.js';
import { eventBus } from '../realtime-event-bus-for-frontend.js';
import { NativeInboxFacebookMessageDoc } from '../../collections/omnichannel.collections.js';
import { NativeInboxTelegramMessageDoc } from '../../collections/omnichannel.collections.js';
import { HandoverDataDoc } from '../../collections/omnichannel.collections.js';
import { NativeInboxConversationDoc } from '../../collections/omnichannel.collections.js';
import { NativeInboxMessageSenderDoc } from '../../collections/omnichannel.collections.js';
import { BaseNativeInboxMessageDoc } from '../../collections/omnichannel.collections.js';
import { FacebookWebhookMessageSchema } from '../../schemas/omnichannel/facebook.schema.js';
import { TelegramWebhookMessageSchema } from '../../schemas/omnichannel/telegram.schema.js';
import z from 'zod';

export const StoreMessageContentSchema = MessageContentSchema.extend({
  src: z.union([FacebookWebhookMessageSchema, TelegramWebhookMessageSchema]).optional().meta({ description: 'Raw source message from the platform (Facebook or Telegram webhook message)' }),
  metadata: NativeInboxMessageMetadataSchema.optional().meta({ description: 'Additional metadata for the message (e.g., runId for observability correlation)' }),
}).strip().meta({ ref: 'StoreMessageContent' });
export type StoreMessageContent = z.infer<typeof StoreMessageContentSchema>;

/**
 * Service for native inbox conversations across all channels.
 * Contains only methods with real logic (event emission, error handling, guards).
 * Thin wrappers have been removed — callers use ConversationStorage directly.
 */
@injectable()
export class UnifiedNativeInboxConversationService {
  private readonly logger = getLogger(UnifiedNativeInboxConversationService.name);

  constructor(
    private readonly conversationStorage: ConversationStorage,
  ) { }

  async updateConversationAiAssignment(
    tenantId: ObjectId,
    conversationId: string,
    conversationAiAssignment: ConversationAiAssignment,
  ): Promise<ConversationAiAssignment> {
    this.logger.info(`Update AI config for conversation ${conversationId} for tenant ${tenantId}`);

    const result = await this.conversationStorage.updateConversationAiAssignment(
      tenantId,
      conversationId,
      conversationAiAssignment,
    );

    this.logger.info(`Successfully updated AI assignment for conversation ${conversationId}`);

    const conversation = await this.conversationStorage.getConversationById(
      new ObjectId(conversationId),
      new ObjectId(tenantId),
    );

    if (conversation) {
      eventBus.emit('conversation:updated', {
        conversationId: new ObjectId(conversationId),
        tenantId,
      });
    }

    return result;
  }

  async updateNativeInboxConversationHandover(
    tenantId: ObjectId,
    conversationId: ObjectId,
    businessEntityId: ObjectId,
    assistantRole: AssistantRole,
    handoverData: HandoverDataDoc,
  ): Promise<void> {
    this.logger.info(`Updating handover for conversation ${conversationId} for tenant ${tenantId}, assistant ${businessEntityId}`);

    await this.conversationStorage.updateNativeInboxConversationHandover(
      tenantId,
      conversationId,
      businessEntityId,
      assistantRole,
      handoverData,
    );

    this.logger.info(`Successfully updated handover for conversation ${conversationId}`);

    const conversation = await this.conversationStorage.getConversationById(conversationId, tenantId);

    if (conversation) {
      eventBus.emit('conversation:updated', {
        conversationId,
        tenantId,
      });
    }
  }

  async findOrCreateConversation(
    channelType: NativeInboxChannelType,
    contactExternalId: string,
    inboxId: string,
    tenantId: ObjectId,
    externalConversationId: string,
  ): Promise<NativeInboxConversationDoc> {
    const createdConversation = await this.conversationStorage.findOrCreateConversationByExternalId(
      channelType,
      contactExternalId,
      inboxId,
      tenantId,
      externalConversationId,
    );

    this.logger.info(
      `Found/created conversation ${createdConversation._id} for ${channelType}:${contactExternalId}`,
    );

    eventBus.emit('conversation:created', {
      conversationId: createdConversation._id,
      tenantId,
    });

    return createdConversation;
  }

  async updateConversationActivityWithChannel(
    channelType: NativeInboxChannelType,
    conversationId: string,
    tenantId: ObjectId,
    direction?: MessageDirection,
    message?: NativeInboxFacebookMessageDoc | NativeInboxTelegramMessageDoc
  ): Promise<void> {
    if (direction === MessageDirection.INTERNAL) {
      this.logger.debug(`Skipping conversation activity update for INTERNAL message in conversation ${conversationId}`);
      return;
    }

    await this.conversationStorage.updateConversationActivityWithChannel(
      channelType,
      conversationId,
      tenantId,
      direction,
      message,
    );
  }

  async archiveConversations(tenantId: ObjectId, inboxId: string): Promise<number> {
    try {
      const result = await this.conversationStorage.archiveConversations(tenantId, inboxId);

      this.logger.info(`Archived ${result} conversations for inbox ${inboxId}`);
      return result;
    } catch (error) {
      this.logger.error(`Error archiving conversations for inbox ${inboxId}: ${error}`);
      return 0;
    }
  }

  async archiveConversation(tenantId: ObjectId, conversationId: string): Promise<boolean> {
    try {
      const result = await this.conversationStorage.archiveConversation(tenantId, conversationId);

      if (!result) {
        this.logger.warn(`Conversation ${conversationId} not found or already archived for tenant ${tenantId}`);
        return false;
      }

      this.logger.info(`Archived conversation ${conversationId} for tenant ${tenantId}`);

      const conversation = await this.conversationStorage.getConversationById(
        new ObjectId(conversationId),
        new ObjectId(tenantId),
      );

      if (conversation) {
        eventBus.emit('conversation:updated', {
          conversationId: new ObjectId(conversationId),
          tenantId,
        });
      }

      return true;
    } catch (error) {
      this.logger.error(`Error archiving conversation ${conversationId}: ${error}`);
      return false;
    }
  }

  async storeInternalMessage(
    channelType: NativeInboxChannelType,
    conversationId: ObjectId,
    tenantId: ObjectId,
    inboxId: ObjectId,
    sender: MessageSender,
    text: string,
    internalMessageType: InternalMessageType,
    metadata?: Record<string, unknown>
  ): Promise<BaseNativeInboxMessageDoc> {
    const message = await this.conversationStorage.storeInternalMessage(
      channelType,
      conversationId,
      tenantId,
      inboxId,
      sender,
      text,
      internalMessageType,
      metadata,
    );

    eventBus.emit('message:new', {
      messageId: message._id instanceof ObjectId ? message._id : new ObjectId(message._id as string),
      conversationId: message.conversationId instanceof ObjectId ? message.conversationId : new ObjectId(message.conversationId as string),
      inboxId: message.inboxId instanceof ObjectId ? message.inboxId : new ObjectId(message.inboxId as string),
      tenantId,
      channel: channelType,
    });

    return message;
  }

  async storeMessage(
    channelType: NativeInboxChannelType,
    content: StoreMessageContent,
    conversationId: string,
    sender: NativeInboxMessageSenderDoc,
    tenantId: ObjectId,
    inboxId: string,
    direction: MessageDirection,
    status: MessageStatusEnum = MessageStatusEnum.SENT,
  ): Promise<NativeInboxFacebookMessageDoc | NativeInboxTelegramMessageDoc> {
    const createdMessage = await this.conversationStorage.storeMessage(
      channelType,
      content,
      conversationId,
      sender,
      tenantId,
      inboxId,
      direction,
      status,
    );

    this.logger.debug(
      `Stored ${direction} message ${createdMessage._id} for conversation ${conversationId}`,
    );

    eventBus.emit('message:new', {
      messageId: createdMessage._id instanceof ObjectId ? createdMessage._id : new ObjectId(createdMessage._id as string),
      conversationId: createdMessage.conversationId instanceof ObjectId ? createdMessage.conversationId : new ObjectId(createdMessage.conversationId as string),
      inboxId: createdMessage.inboxId instanceof ObjectId ? createdMessage.inboxId : new ObjectId(createdMessage.inboxId as string),
      tenantId,
      channel: channelType,
    });

    return createdMessage;
  }
}
