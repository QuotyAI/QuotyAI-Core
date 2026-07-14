import { injectable } from 'tsyringe';
import { Collection, Filter, ObjectId, UpdateFilter } from 'mongodb';
import { QuotyAIMongoDb } from '../../config/database.config.js';
import {
  BaseNativeInboxMessageDoc,
  HandoverDataDoc,
  NativeInboxContactDoc,
  NativeInboxConversationDoc,
  NativeInboxDoc,
  NativeInboxFacebookMessageDoc,
  NativeInboxMessageImageAttachmentDoc,
  NativeInboxMessageSenderDoc,
  NativeInboxTelegramMessageDoc,
} from '../../collections/omnichannel.collections.js';
import {
  AssistantRole,
  InternalMessageType,
  MessageDirection,
  MessageStatusEnum,
  NativeInboxChannelType,
  NativeInboxStatus,
  SendingMessageMode,
  AssistantSelectorStrategy,
} from '../../schemas/enums.schema.js';
import {
  ConversationAiAssignment,
  MessageSender,
  NativeInboxConversationsResponse,
  NativeInboxConversationsSearch,
  NativeInboxConversationDto,
  NativeInboxConversationSchema,
  NativeInboxMessageMetadata,
  parseConversationReplyActor,
} from '../../schemas/omnichannel/native-inbox-common.schema.js';
import { FacebookWebhookMessage } from '../../schemas/omnichannel/facebook.schema.js';
import { TelegramWebhookMessage } from '../../schemas/omnichannel/telegram.schema.js';

// -- Local Types ──────────────────────────────────────────

type StoreMessageContent = {
  text?: string;
  attachments?: NativeInboxMessageImageAttachmentDoc[];
  externalId?: string;
  src?: FacebookWebhookMessage | TelegramWebhookMessage;
  metadata?: NativeInboxMessageMetadata;
};

// ── Storage ──────────────────────────────────────────────

@injectable()
export class ConversationStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  private getCollectionByChannelType(channelType: NativeInboxChannelType): Collection<NativeInboxFacebookMessageDoc> | Collection<NativeInboxTelegramMessageDoc> {
    if (channelType === NativeInboxChannelType.FACEBOOK) {
      return this.db.facebookRawMessagesCollection;
    } else if (channelType === NativeInboxChannelType.TELEGRAM) {
      return this.db.telegramRawMessagesCollection;
    }
    throw new Error(`Unsupported channel type: ${channelType}`);
  }

  // ── Conversations ──────────────────────────────────────

  async getConversationsByTenant(
    tenantId: ObjectId,
    searchParams: NativeInboxConversationsSearch,
  ): Promise<NativeInboxConversationsResponse> {
    const filter: Filter<NativeInboxConversationDoc> = {
      tenantId: new ObjectId(tenantId),
      deletedAt: { $exists: false },
    };

    if (searchParams.channel) {
      filter.channel = searchParams.channel;
    }

    if (searchParams.inboxId) {
      filter.inboxId = new ObjectId(searchParams.inboxId);
    }

    if (searchParams.dateFrom || searchParams.dateTo) {
      filter.createdAt = {};
      if (searchParams.dateFrom) {
        filter.createdAt.$gte = searchParams.dateFrom;
      }
      if (searchParams.dateTo) {
        filter.createdAt.$lte = searchParams.dateTo;
      }
    }

    const page = searchParams.page ?? 1;
    const limit = searchParams.limit ?? 20;
    const skip = (page - 1) * limit;

    const sortField = searchParams.sort ?? 'createdAt';
    const sortOrder = searchParams.order ?? 'desc';
    const sortOptions: { [key: string]: 1 | -1 } = {
      [sortField]: sortOrder === 'asc' ? 1 : -1,
    };

    const total = await this.db.nativeInboxConversationsCollection.countDocuments(filter);

    const conversations = await this.db.nativeInboxConversationsCollection
      .find(filter)
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .toArray();

    const results: NativeInboxConversationDto[] = [];

    const contactIds = [...new Set(conversations.map(c => c.contactId))];
    const contacts = await this.db.nativeInboxContactsCollection
      .find({ _id: { $in: contactIds } })
      .toArray();

    const contactMap = new Map(
      contacts.map(contact => [contact._id.toString(), contact])
    );

    for (const conversation of conversations) {
      results.push(NativeInboxConversationSchema.parse({
        ...conversation,
        contact: contactMap.get(conversation.contactId.toString()),
        replyActor: parseConversationReplyActor(conversation.aiReplyAssistantAssignment)
      }));
    }

    const totalPages = Math.ceil(total / limit);

    return {
      conversations: results,
      pagination: {
        total,
        totalPages,
      },
    };
  }

  async getConversationById(
    conversationId: ObjectId,
    tenantId: ObjectId,
  ): Promise<NativeInboxConversationDto | null> {
    const conversation = await this.db.nativeInboxConversationsCollection.findOne({
      _id: conversationId,
      tenantId: tenantId,
      deletedAt: { $exists: false },
    });

    if (!conversation) return null;

    return NativeInboxConversationSchema.parse(conversation);
  }

  async findOrCreateConversationByExternalId(
    channelType: NativeInboxChannelType,
    contactExternalId: string,
    inboxId: string,
    tenantId: ObjectId,
    externalConversationId: string,
  ): Promise<NativeInboxConversationDoc> {
    const contact = await this.db.nativeInboxContactsCollection.findOne({
      tenantId: new ObjectId(tenantId),
      'channelIdentifiers.channel': channelType,
      'channelIdentifiers.identifier': contactExternalId,
      deletedAt: { $exists: false },
    });

    if (!contact) {
      throw new Error(`Contact not found for ${channelType}:${contactExternalId} in tenant ${tenantId}`);
    }

    const existing = await this.db.nativeInboxConversationsCollection.findOne({
      tenantId: new ObjectId(tenantId),
      contactId: contact._id,
      inboxId: new ObjectId(inboxId),
      externalId: externalConversationId,
      deletedAt: { $exists: false },
    });

    if (existing) {
      return existing;
    }

    const inbox = await this.db.nativeInboxCollection.findOne({
      _id: new ObjectId(inboxId),
      tenantId: new ObjectId(tenantId),
      deletedAt: { $exists: false },
    });

    const createdConversation: NativeInboxConversationDoc = {
      _id: new ObjectId(),
      tenantId: new ObjectId(tenantId),
      inboxId: new ObjectId(inboxId),
      contactId: contact._id,
      channel: channelType,
      externalId: externalConversationId,
      aiReplyAssistantAssignment: inbox?.defaultAiReplyAssistantAssignment,
      createdAt: new Date(),
    };

    await this.db.nativeInboxConversationsCollection.insertOne(createdConversation);

    return createdConversation;
  }

  async updateConversationAiAssignment(
    tenantId: ObjectId,
    conversationId: string,
    conversationAiAssignment: ConversationAiAssignment,
  ): Promise<ConversationAiAssignment> {
    const tenantObjectId = new ObjectId(tenantId);
    const conversationObjectId = new ObjectId(conversationId);

    const existingConversation = await this.db.nativeInboxConversationsCollection.findOne({
      _id: conversationObjectId,
      tenantId: tenantObjectId,
    });

    if (!existingConversation) {
      throw new Error(`Conversation not found: ${conversationId}`);
    }

    const updateResult = await this.db.nativeInboxConversationsCollection.updateOne(
      { _id: conversationObjectId, tenantId: tenantObjectId },
      {
        $set: {
          aiReplyAssistantAssignment: conversationAiAssignment,
          updatedAt: new Date(),
        },
      },
    );

    if (updateResult.modifiedCount === 0) {
      return conversationAiAssignment;
    }

    return conversationAiAssignment;
  }

  async updateNativeInboxConversationHandover(
    tenantId: ObjectId,
    conversationId: ObjectId,
    assistantId: ObjectId,
    assistantRole: AssistantRole,
    handoverData: HandoverDataDoc,
  ): Promise<void> {
    const existingConversation = await this.db.nativeInboxConversationsCollection.findOne({
      _id: conversationId,
      tenantId: tenantId,
    });

    if (!existingConversation) {
      throw new Error(`Conversation not found: ${conversationId}`);
    }

    const inbox = await this.db.nativeInboxCollection.findOne({
      _id: existingConversation.inboxId,
      tenantId: tenantId,
    });

    if (!inbox) {
      throw new Error(`Inbox not found: ${existingConversation.inboxId}`);
    }

    const existingAssignment = existingConversation.aiReplyAssistantAssignment;
    const sendingMessageMode = existingAssignment?.sendingMessageMode || SendingMessageMode.SILENT;

    const updatedAssignment = {
      assistantSelectorStrategy: existingAssignment?.assistantSelectorStrategy || AssistantSelectorStrategy.DYNAMIC_LATEST,
      assistantId,
      assistantRole,
      businessEntityId: inbox.businessEntityId,
      sendingMessageMode,
      handover: handoverData,
    };

    const updateResult = await this.db.nativeInboxConversationsCollection.updateOne(
      { _id: conversationId, tenantId: tenantId },
      {
        $set: {
          aiReplyAssistantAssignment: updatedAssignment,
          updatedAt: new Date(),
        },
      },
    );

    if (updateResult.modifiedCount === 0) {
      return;
    }
  }

  async updateConversationActivity(
    conversationId: string,
    tenantId: ObjectId,
    direction?: MessageDirection,
    messageText?: string,
  ): Promise<void> {
    if (direction === MessageDirection.INTERNAL) {
      return;
    }

    const setFields: Partial<NativeInboxConversationDoc> = {
      updatedAt: new Date(),
    };

    if (direction === MessageDirection.INBOUND) {
      setFields.lastInboundMessage = {
        text: messageText,
        createdAt: new Date(),
      };
    } else if (direction === MessageDirection.OUTBOUND) {
      setFields.lastOutboundMessage = {
        text: messageText,
        createdAt: new Date(),
      };
    }

    const updateObj: UpdateFilter<NativeInboxConversationDoc> = { $set: setFields };

    if (direction === MessageDirection.INBOUND) {
      updateObj.$inc = { unreadCount: 1 };
    }

    await this.db.nativeInboxConversationsCollection.updateOne(
      { _id: new ObjectId(conversationId), tenantId: new ObjectId(tenantId) },
      updateObj,
    );
  }

  async updateConversationActivityWithChannel(
    channelType: NativeInboxChannelType,
    conversationId: string,
    tenantId: ObjectId,
    direction?: MessageDirection,
    message?: NativeInboxFacebookMessageDoc | NativeInboxTelegramMessageDoc,
  ): Promise<void> {
    if (direction === MessageDirection.INTERNAL) {
      return;
    }

    const update: Partial<NativeInboxConversationDoc> = {
      updatedAt: new Date(),
    };

    if (message) {
      if (direction === MessageDirection.INBOUND) {
        update.lastInboundMessage = {
          text: message.text,
          createdAt: new Date(),
        };
      } else if (direction === MessageDirection.OUTBOUND) {
        update.lastOutboundMessage = {
          text: message.text,
          createdAt: new Date(),
        };
      }
    }

    const updateObj: UpdateFilter<NativeInboxConversationDoc> = { $set: update };

    if (direction === MessageDirection.INBOUND) {
      updateObj.$inc = { unreadCount: 1 };
    }

    await this.db.nativeInboxConversationsCollection.updateOne(
      { _id: new ObjectId(conversationId), tenantId: new ObjectId(tenantId) },
      updateObj,
    );
  }

  async updateConversationCustomAttributes(
    tenantId: ObjectId,
    conversationId: ObjectId,
    attributes: Record<string, unknown>,
  ): Promise<void> {
    await this.db.nativeInboxConversationsCollection.updateOne(
      { _id: new ObjectId(conversationId), tenantId: new ObjectId(tenantId) },
      { $set: { customAttributes: attributes, updatedAt: new Date() } },
    );
  }

  async updateConversationReadStatus(
    conversationId: string,
    tenantId: ObjectId,
    lastReadAt: Date,
  ): Promise<void> {
    await this.db.nativeInboxConversationsCollection.updateOne(
      {
        _id: new ObjectId(conversationId),
        tenantId: new ObjectId(tenantId),
      },
      {
        $set: {
          lastReadAt,
          updatedAt: new Date(),
        },
      },
    );
  }

  async archiveConversation(
    tenantId: ObjectId,
    conversationId: string,
  ): Promise<boolean> {
    const result = await this.db.nativeInboxConversationsCollection.updateOne(
      {
        _id: new ObjectId(conversationId),
        tenantId: new ObjectId(tenantId),
        deletedAt: { $exists: false },
      },
      { $set: { deletedAt: new Date(), updatedAt: new Date() } },
    );

    return result.modifiedCount > 0;
  }

  async archiveConversations(
    tenantId: ObjectId,
    inboxId: string,
  ): Promise<number> {
    const result = await this.db.nativeInboxConversationsCollection.updateMany(
      {
        inboxId: new ObjectId(inboxId),
        tenantId: new ObjectId(tenantId),
        deletedAt: { $exists: false },
      },
      { $set: { deletedAt: new Date(), updatedAt: new Date() } },
    );

    return result.modifiedCount;
  }

  async markConversationAsRead(
    channelType: NativeInboxChannelType,
    conversationId: string,
    tenantId: ObjectId,
  ): Promise<number> {
    const collection = this.getCollectionByChannelType(channelType);
    const result = await collection.updateMany(
      {
        conversationId: new ObjectId(conversationId),
        tenantId: new ObjectId(tenantId),
        direction: MessageDirection.INBOUND,
        status: { $ne: MessageStatusEnum.READ },
        deletedAt: { $exists: false },
      },
      {
        $set: {
          status: MessageStatusEnum.READ,
          readAt: new Date(),
          updatedAt: new Date(),
        },
      },
    );

    await this.db.nativeInboxConversationsCollection.updateOne(
      { _id: new ObjectId(conversationId) },
      { $set: { unreadCount: 0 } },
    );

    return result.modifiedCount;
  }

  // ── Contacts ───────────────────────────────────────────

  async createContact(
    tenantId: ObjectId,
    contactData: Omit<NativeInboxContactDoc, '_id' | 'createdAt' | 'updatedAt'>,
  ): Promise<NativeInboxContactDoc> {
    const contact: Omit<NativeInboxContactDoc, '_id'> = {
      ...contactData,
      createdAt: new Date(),
    };

    const result = await this.db.nativeInboxContactsCollection.insertOne(
      contact as NativeInboxContactDoc,
    );
    const createdContact = { ...contact, _id: result.insertedId };

    return createdContact;
  }

  async getContactById(
    contactId: ObjectId,
    tenantId: ObjectId,
  ): Promise<NativeInboxContactDoc | null> {
    return this.db.nativeInboxContactsCollection.findOne({
      _id: contactId,
      tenantId: new ObjectId(tenantId),
    });
  }

  async findContactByChannelIdentifier(
    tenantId: ObjectId,
    channelType: NativeInboxChannelType,
    identifier: string,
  ): Promise<NativeInboxContactDoc | null> {
    return this.db.nativeInboxContactsCollection.findOne({
      tenantId: new ObjectId(tenantId),
      'channelIdentifiers.channel': channelType,
      'channelIdentifiers.identifier': identifier,
      deletedAt: { $exists: false },
    });
  }

  async updateContactByChannelIdentifier(
    tenantId: ObjectId,
    channelType: NativeInboxChannelType,
    identifier: string,
    updates: Partial<NativeInboxContactDoc>,
  ): Promise<void> {
    await this.db.nativeInboxContactsCollection.updateOne(
      {
        tenantId: new ObjectId(tenantId),
        'channelIdentifiers.channel': channelType,
        'channelIdentifiers.identifier': identifier,
      },
      { $set: { ...updates, updatedAt: new Date() } },
    );
  }

  async updateContactCustomAttributes(
    tenantId: ObjectId,
    contactId: ObjectId,
    attributes: Record<string, unknown>,
  ): Promise<void> {
    await this.db.nativeInboxContactsCollection.updateOne(
      { _id: new ObjectId(contactId), tenantId: new ObjectId(tenantId) },
      { $set: { customAttributes: attributes, updatedAt: new Date() } },
    );
  }

  // ── Messages ───────────────────────────────────────────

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
    const collection = this.getCollectionByChannelType(channelType);

    if (content.externalId) {
      const existingMessage = await collection.findOne({
        externalId: content.externalId,
        tenantId: new ObjectId(tenantId),
        deletedAt: { $exists: false },
      });

      if (existingMessage) {
        const updateData: Record<string, unknown> = {
          status,
          updatedAt: new Date(),
        };

        if (content.text !== undefined) {
          updateData.text = content.text;
        }

        if (content.attachments !== undefined) {
          updateData.attachments = content.attachments;
        }

        if (content.src) {
          await collection.updateOne(
            { _id: existingMessage._id },
            {
              $set: updateData,
              $push: { events: content.src },
            },
          );
        } else {
          await collection.updateOne(
            { _id: existingMessage._id },
            { $set: updateData },
          );
        }

        const updatedMessage = await collection.findOne({ _id: existingMessage._id });
        return updatedMessage as unknown as NativeInboxFacebookMessageDoc | NativeInboxTelegramMessageDoc;
      }
    }

    const baseMessage: BaseNativeInboxMessageDoc = {
      _id: new ObjectId(),
      tenantId: new ObjectId(tenantId),
      conversationId: new ObjectId(conversationId),
      inboxId: new ObjectId(inboxId),
      direction,
      status,
      text: content.text,
      sender,
      attachedImages: content.attachments,
      externalId: content.externalId,
      visibleForCustomer: true,
      visibleForAi: true,
      metadata: content.metadata,
      createdAt: new Date(),
    };

    let createdMessage: NativeInboxFacebookMessageDoc | NativeInboxTelegramMessageDoc;
    if (channelType === NativeInboxChannelType.FACEBOOK) {
      const fbMessage: NativeInboxFacebookMessageDoc = {
        ...baseMessage,
        events: content.src ? [content.src as unknown as FacebookWebhookMessage] : [],
      };
      await this.db.facebookRawMessagesCollection.insertOne(fbMessage);
      createdMessage = fbMessage;
    } else if (channelType === NativeInboxChannelType.TELEGRAM) {
      const tgMessage: NativeInboxTelegramMessageDoc = {
        ...baseMessage,
        events: [],
      };
      await this.db.telegramRawMessagesCollection.insertOne(tgMessage);
      createdMessage = tgMessage;
    } else {
      throw new Error(`Unsupported channel type for storeMessage: ${channelType}`);
    }

    await this.updateConversationActivityWithChannel(channelType, conversationId, tenantId, direction, createdMessage);

    return createdMessage;
  }

  async storeInternalMessage(
    channelType: NativeInboxChannelType,
    conversationId: ObjectId,
    tenantId: ObjectId,
    inboxId: ObjectId,
    sender: MessageSender,
    text: string,
    internalMessageType: InternalMessageType,
    metadata?: Record<string, unknown>,
  ): Promise<BaseNativeInboxMessageDoc> {
    const message: BaseNativeInboxMessageDoc = {
      _id: new ObjectId(),
      tenantId: tenantId,
      conversationId: conversationId,
      inboxId: inboxId,
      sender,
      direction: MessageDirection.INTERNAL,
      status: MessageStatusEnum.SENT,
      text,
      externalId: `system_${Date.now()}`,
      internalData: {
        type: internalMessageType,
        metadata,
      },
      visibleForCustomer: false,
      visibleForAi: true,
      createdAt: new Date(),
    };

    if (channelType === NativeInboxChannelType.FACEBOOK) {
      await this.db.facebookRawMessagesCollection.insertOne({
        ...message,
        events: [],
      });
    } else if (channelType === NativeInboxChannelType.TELEGRAM) {
      await this.db.telegramRawMessagesCollection.insertOne({
        ...message,
        events: [],
      });
    } else {
      throw new Error(`Unsupported channel type for internal messages: ${channelType}`);
    }

    return message;
  }

  async findMessageByExternalId(
    channelType: NativeInboxChannelType,
    externalId: string,
    tenantId: ObjectId,
  ): Promise<NativeInboxFacebookMessageDoc | NativeInboxTelegramMessageDoc | null> {
    const collection = this.getCollectionByChannelType(channelType);
    return collection.findOne({
      externalId,
      tenantId: new ObjectId(tenantId),
      deletedAt: { $exists: false },
    });
  }

  async getMessagesByConversation(
    channelType: NativeInboxChannelType,
    conversationId: ObjectId,
    tenantId: ObjectId,
    options: { limit?: number; before?: string },
  ): Promise<NativeInboxFacebookMessageDoc[] | NativeInboxTelegramMessageDoc[]> {
    const collection = this.getCollectionByChannelType(channelType);
    const query: Filter<BaseNativeInboxMessageDoc> = {
      conversationId: conversationId,
      tenantId: tenantId,
      deletedAt: { $exists: false },
    };

    if (options.before) {
      const beforeMessage = await collection.findOne({
        _id: new ObjectId(options.before),
      } as Filter<BaseNativeInboxMessageDoc>);
      if (beforeMessage) {
        query.createdAt = { $lt: beforeMessage.createdAt };
      }
    }

    return collection
      .find(query)
      .sort({ createdAt: 1 })
      .limit(options.limit || 30)
      .toArray();
  }

  async updateMessageById(
    channelType: NativeInboxChannelType,
    messageId: string,
    tenantId: ObjectId,
    updates: Partial<BaseNativeInboxMessageDoc>,
  ): Promise<boolean> {
    const collection = this.getCollectionByChannelType(channelType);
    const result = await collection.updateOne(
      { _id: new ObjectId(messageId), tenantId: new ObjectId(tenantId) },
      { $set: { ...updates, updatedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async updateMessageStatusWithEvent(
    channelType: NativeInboxChannelType,
    externalId: string,
    tenantId: ObjectId,
    status: MessageStatusEnum,
    eventType: string,
    eventData: Record<string, unknown>,
    timestamp?: Date,
  ): Promise<boolean> {
    const collection = this.getCollectionByChannelType(channelType);

    let event: FacebookWebhookMessage | TelegramWebhookMessage;
    if (channelType === NativeInboxChannelType.FACEBOOK) {
      event = {
        mid: externalId,
        text: eventData.text as string | undefined,
      } as FacebookWebhookMessage;
    } else if (channelType === NativeInboxChannelType.TELEGRAM) {
      event = {
        message_id: (eventData.messageId as number) ?? 0,
        from: { id: 0, first_name: 'System' },
        chat: { id: 0, type: 'private' },
        date: Math.floor(Date.now() / 1000),
        text: eventData.text as string | undefined,
      } as TelegramWebhookMessage;
    } else {
      throw new Error(`Unsupported channel type for updateMessageStatusWithEvent: ${channelType}`);
    }

    const updateData: Record<string, unknown> = {
      status,
      updatedAt: new Date(),
    };

    if (status === MessageStatusEnum.DELIVERED && timestamp) {
      updateData.deliveredAt = timestamp;
    } else if (status === MessageStatusEnum.READ && timestamp) {
      updateData.readAt = timestamp;
    }

    const result = await collection.updateOne(
      {
        externalId,
        tenantId: new ObjectId(tenantId),
        deletedAt: { $exists: false },
      },
      {
        $set: updateData,
        $push: { events: event },
      },
    );

    return result.modifiedCount > 0;
  }

  async addEventToMessage(
    channelType: NativeInboxChannelType,
    externalId: string,
    tenantId: ObjectId,
    eventType: string,
    eventData: Record<string, unknown>,
    messageId?: number,
  ): Promise<boolean> {
    const collection = this.getCollectionByChannelType(channelType);

    let event: FacebookWebhookMessage | TelegramWebhookMessage;
    if (channelType === NativeInboxChannelType.FACEBOOK) {
      event = {
        mid: externalId,
        text: eventData.text as string | undefined,
      } as FacebookWebhookMessage;
    } else if (channelType === NativeInboxChannelType.TELEGRAM) {
      event = {
        message_id: messageId ?? 0,
        from: { id: 0, first_name: 'System' },
        chat: { id: 0, type: 'private' },
        date: Math.floor(Date.now() / 1000),
        text: eventData.text as string | undefined,
      } as TelegramWebhookMessage;
    } else {
      throw new Error(`Unsupported channel type for addEventToMessage: ${channelType}`);
    }

    const result = await collection.updateOne(
      {
        externalId,
        tenantId: new ObjectId(tenantId),
        deletedAt: { $exists: false },
      },
      {
        $push: { events: event },
        $set: { updatedAt: new Date() },
      },
    );

    return result.modifiedCount > 0;
  }

  async softDeleteMessage(
    channelType: NativeInboxChannelType,
    messageId: string,
    tenantId: ObjectId,
  ): Promise<boolean> {
    const collection = this.getCollectionByChannelType(channelType);
    const result = await collection.updateOne(
      { _id: new ObjectId(messageId), tenantId: new ObjectId(tenantId) },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async softDeleteMessagesByConversation(
    channelType: NativeInboxChannelType,
    conversationId: string,
    tenantId: ObjectId,
  ): Promise<number> {
    const collection = this.getCollectionByChannelType(channelType);
    const result = await collection.updateMany(
      {
        conversationId: new ObjectId(conversationId),
        tenantId: new ObjectId(tenantId),
        deletedAt: { $exists: false },
      },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount;
  }

  async countMessagesByConversation(
    channelType: NativeInboxChannelType,
    conversationId: string,
    tenantId: ObjectId,
  ): Promise<number> {
    const collection = this.getCollectionByChannelType(channelType);
    return collection.countDocuments({
      conversationId: new ObjectId(conversationId),
      tenantId: new ObjectId(tenantId),
      deletedAt: { $exists: false },
    });
  }

  async getUnreadCount(
    channelType: NativeInboxChannelType,
    conversationId: string,
    tenantId: ObjectId,
  ): Promise<number> {
    const collection = this.getCollectionByChannelType(channelType);
    return collection.countDocuments({
      conversationId: new ObjectId(conversationId),
      tenantId: new ObjectId(tenantId),
      direction: MessageDirection.INBOUND,
      status: { $ne: MessageStatusEnum.READ },
      deletedAt: { $exists: false },
    });
  }

  // ── Inboxes ─────────────────────────────────────────────

  async getInboxById(inboxId: ObjectId): Promise<NativeInboxDoc | null> {
    return this.db.nativeInboxCollection.findOne({ _id: inboxId, deletedAt: { $exists: false } });
  }

  async getInboxByTenantAndChannel(tenantId: ObjectId, channel: NativeInboxChannelType): Promise<NativeInboxDoc | null> {
    return this.db.nativeInboxCollection.findOne({ tenantId, channel, deletedAt: { $exists: false } });
  }

  async getInboxesByTenant(tenantId: ObjectId): Promise<NativeInboxDoc[]> {
    return this.db.nativeInboxCollection
      .find({ tenantId, deletedAt: { $exists: false } })
      .toArray();
  }

  async getInboxByTenantAndId(inboxId: string, tenantId: ObjectId): Promise<NativeInboxDoc | null> {
    return this.db.nativeInboxCollection.findOne({
      _id: new ObjectId(inboxId),
      tenantId,
      deletedAt: { $exists: false },
    });
  }

  async getInboxesByChannel(tenantId: ObjectId, channel: NativeInboxChannelType): Promise<NativeInboxDoc[]> {
    return this.db.nativeInboxCollection
      .find({ tenantId, channel, deletedAt: { $exists: false } })
      .toArray();
  }

  async updateInboxAiReplyAssignment(inboxId: string, tenantId: ObjectId, aiAssignment: ConversationAiAssignment | null): Promise<{ success: boolean; error?: string }> {
    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    updateData.defaultAiReplyAssistantAssignment = aiAssignment;

    const result = await this.db.nativeInboxCollection.updateOne(
      { _id: new ObjectId(inboxId), tenantId, deletedAt: { $exists: false } },
      { $set: updateData },
    );

    if (result.matchedCount === 0) {
      return { success: false, error: 'Inbox not found' };
    }
    return { success: true };
  }

  async getInboxesByAssistantId(assistantId: string, tenantId: ObjectId): Promise<NativeInboxDoc[]> {
    return this.db.nativeInboxCollection
      .find({
        tenantId,
        deletedAt: { $exists: false },
        'defaultAiReplyAssistantAssignment.assistantId': assistantId,
      })
      .toArray();
  }

  async getInboxesByBusinessEntityId(businessEntityId: ObjectId, tenantId: ObjectId): Promise<NativeInboxDoc[]> {
    return this.db.nativeInboxCollection
      .find({ tenantId, businessEntityId, deletedAt: { $exists: false } })
      .toArray();
  }

  async getInboxByPageId(pageId: string, tenantId?: ObjectId): Promise<NativeInboxDoc | null> {
    const query: Filter<NativeInboxDoc> = {
      channel: NativeInboxChannelType.FACEBOOK,
      'credentials.pageId': pageId,
      deletedAt: { $exists: false },
    };
    if (tenantId) {
      query.tenantId = tenantId;
    }
    return this.db.nativeInboxCollection.findOne(query);
  }

  async getInboxByBotUsername(botUsername: string, tenantId?: ObjectId): Promise<NativeInboxDoc | null> {
    const query: Filter<NativeInboxDoc> = {
      channel: NativeInboxChannelType.TELEGRAM,
      'credentials.botUsername': botUsername,
      deletedAt: { $exists: false },
    };
    if (tenantId) {
      query.tenantId = tenantId;
    }
    return this.db.nativeInboxCollection.findOne(query);
  }

  async getInboxByBotToken(botToken: string, tenantId?: ObjectId): Promise<NativeInboxDoc | null> {
    const query: Filter<NativeInboxDoc> = {
      channel: NativeInboxChannelType.TELEGRAM,
      'credentials.botToken': botToken,
      deletedAt: { $exists: false },
    };
    if (tenantId) {
      query.tenantId = tenantId;
    }
    return this.db.nativeInboxCollection.findOne(query);
  }

  async createInbox(inbox: Omit<NativeInboxDoc, '_id'>): Promise<ObjectId> {
    const result = await this.db.nativeInboxCollection.insertOne(inbox as NativeInboxDoc);
    return result.insertedId;
  }

  async updateInboxById(inboxId: string, updateData: Partial<NativeInboxDoc>): Promise<void> {
    await this.db.nativeInboxCollection.updateOne(
      { _id: new ObjectId(inboxId) },
      { $set: updateData },
    );
  }

  async softDeleteInbox(inboxId: string, status?: NativeInboxStatus): Promise<void> {
    const setFields: Record<string, unknown> = { deletedAt: new Date(), updatedAt: new Date() };
    if (status) {
      setFields.status = status;
    }
    await this.db.nativeInboxCollection.updateOne(
      { _id: new ObjectId(inboxId) },
      { $set: setFields },
    );
  }

  async getConversationByExternalId(tenantId: ObjectId, channel: NativeInboxChannelType, externalId: string): Promise<NativeInboxConversationDoc | null> {
    return this.db.nativeInboxConversationsCollection.findOne({
      tenantId,
      channel,
      externalId,
      deletedAt: { $exists: false },
    });
  }

  async getConversationByExternalIdAndInbox(tenantId: ObjectId, inboxId: ObjectId, externalId: string): Promise<NativeInboxConversationDoc | null> {
    return this.db.nativeInboxConversationsCollection.findOne({
      tenantId,
      inboxId,
      externalId,
      deletedAt: { $exists: false },
    });
  }

  async getConversationByIdWithInboxCheck(conversationId: ObjectId, tenantId: ObjectId, inboxId: ObjectId): Promise<NativeInboxConversationDoc | null> {
    return this.db.nativeInboxConversationsCollection.findOne({
      _id: conversationId,
      tenantId,
      inboxId,
      deletedAt: { $exists: false },
    });
  }

  async countConversationsByInbox(inboxId: ObjectId, tenantId: ObjectId): Promise<number> {
    return this.db.nativeInboxConversationsCollection.countDocuments({
      inboxId,
      tenantId,
      deletedAt: { $exists: false },
    });
  }

  async countMessagesByChannelInbox(inboxId: ObjectId, tenantId: ObjectId, channel: NativeInboxChannelType, direction: MessageDirection): Promise<number> {
    const collection = this.getCollectionByChannelType(channel);
    return collection.countDocuments({
      inboxId,
      tenantId,
      direction,
      deletedAt: { $exists: false },
    });
  }

  async findConversationsByInbox(inboxId: ObjectId, tenantId: ObjectId, limit: number = 100): Promise<NativeInboxConversationDoc[]> {
    return this.db.nativeInboxConversationsCollection
      .find({ inboxId, tenantId, deletedAt: { $exists: false } })
      .limit(limit)
      .toArray();
  }

  async findMessagesByConversationSorted(conversationId: ObjectId, tenantId: ObjectId, channel: NativeInboxChannelType): Promise<NativeInboxFacebookMessageDoc[] | NativeInboxTelegramMessageDoc[]> {
    const collection = this.getCollectionByChannelType(channel);
    return collection
      .find({ conversationId, tenantId, deletedAt: { $exists: false } })
      .sort({ createdAt: 1 })
      .toArray() as Promise<NativeInboxFacebookMessageDoc[] | NativeInboxTelegramMessageDoc[]>;
  }

  async updateInboxLastWebhookReceived(tenantId: ObjectId, channel: NativeInboxChannelType, pageId: string): Promise<void> {
    const query: Filter<NativeInboxDoc> = { tenantId, channel };
    if (channel === NativeInboxChannelType.FACEBOOK) {
      query['credentials.pageId'] = pageId;
    }
    await this.db.nativeInboxCollection.updateOne(
      query,
      { $set: { 'credentials.lastWebhookReceivedAt': new Date() } },
    );
  }

  async updateTelegramInboxWebhookSecret(inboxId: string, webhookSecret: string): Promise<void> {
    await this.db.nativeInboxCollection.updateOne(
      { _id: new ObjectId(inboxId) },
      { $set: { webhookSecret, updatedAt: new Date() } },
    );
  }
}
