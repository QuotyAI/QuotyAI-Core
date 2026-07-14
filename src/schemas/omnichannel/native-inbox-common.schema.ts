import { z } from 'zod';
import { AssistantRoleSchema, AssistantSelectorStrategySchema, AssistantSelectorStrategy, ConversationReplyActor, ConversationReplyActorSchema, InboxStatusSchema, InternalMessageTypeSchema, MessageDirectionSchema, MessageStatusSchema, NativeInboxChannelType, NativeInboxChannelTypeSchema, SenderTypeSchema, SendingMessageModeSchema, SortOrderSchema, UnifiedInboxChannelTypeSchema, NativeInboxAttachmentTypeSchema, ParseModeSchema } from '../enums.schema';
import { MongoDbIdParamSchema, createMongoDbIdSchema, UnifiedConversationIdSchema, ImageOcrResultSchema } from '../common.schema';
import { BaseInboxBridgeSchema } from './chatwoot.schema';
import { ObjectId } from 'mongodb';

export const NativeInboxMessageMetadataSchema = z.object({
    assistantPipelineRunId: MongoDbIdParamSchema.optional().meta({ description: 'Sales Assistant Run ID for correlating messages, langchain run and LLM observability' }),
}).meta({ ref: 'NativeInboxMessageMetadata' });
export type NativeInboxMessageMetadata = z.infer<typeof NativeInboxMessageMetadataSchema>;

export const NativeInboxConversationIdSchema = UnifiedConversationIdSchema
    .refine(
        data => Object.values(NativeInboxChannelType).includes(data.channel as NativeInboxChannelType),
        { message: "Conversation is not a native inbox channel" }
    )
    .transform(data => new ObjectId(data.value));

export type NativeInboxConversationId = z.infer<typeof NativeInboxConversationIdSchema>;



export const CustomAttributeEntrySchema = z.object({
    key: z.string(),
    value: z.string().optional(),
}).meta({ ref: 'CustomAttributeEntry' });
export type CustomAttributeEntry = z.infer<typeof CustomAttributeEntrySchema>;

export const ChannelIdentifierSchema = z.object({
    channel: NativeInboxChannelTypeSchema,
    identifier: z.string(),
    username: z.string().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
}).meta({ ref: 'ChannelIdentifier' });
export type ChannelIdentifier = z.infer<typeof ChannelIdentifierSchema>;

export const BaseContactSchema = z.object({
    _id: createMongoDbIdSchema('Contact._id').meta({ description: 'Contact ID' }),
    name: z.string().optional(),
    email: z.string().optional(),
    phone: z.string().optional(),
    avatarUrl: z.string().optional(),
    channelIdentifiers: z.array(ChannelIdentifierSchema).optional(),
    customAttributes: z.record(z.string(), z.unknown()).optional(),
    lastActivityAt: z.date().optional(),
    createdAt: z.date(),
}).meta({ ref: 'BaseContact' });
export type BaseContact = z.infer<typeof BaseContactSchema>;

export const NativeInboxContactSchema = BaseContactSchema.extend({
    source: z.string().optional(),
    tagIds: z.array(z.string()).optional(),
    updatedAt: z.date().optional(),
}).meta({ ref: 'NativeInboxContact' });
export type NativeInboxContact = z.infer<typeof NativeInboxContactSchema>;

export const MessageSenderSchema = z.object({
    id: z.string(),
    type: SenderTypeSchema
}).meta({ ref: 'MessageSender' });
export type MessageSender = z.infer<typeof MessageSenderSchema>;

export const MessageImageAttachmentSchema = z.object({
    url: z.string(),
    gcsUrl: z.string().optional().meta({ description: 'Google Cloud Storage URL for the attachment' }),
    mimeType: z.string().optional(),
    filename: z.string().optional(),
    size: z.number().optional(),
    thumbnailUrl: z.string().optional(),
    ocr: ImageOcrResultSchema.optional().meta({ description: 'OCR extraction result for image attachments' }),
}).meta({ ref: 'MessageImageAttachment' });
export type MessageImageAttachment = z.infer<typeof MessageImageAttachmentSchema>;

export const MessageVideoAttachmentSchema = z.object({
    url: z.string(),
    gcsUrl: z.string().optional().meta({ description: 'Google Cloud Storage URL for the attachment' }),
    mimeType: z.string().optional(),
    filename: z.string().optional(),
    size: z.number().optional(),
    thumbnailUrl: z.string().optional(),
    duration: z.number().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
}).meta({ ref: 'MessageVideoAttachment' });
export type MessageVideoAttachment = z.infer<typeof MessageVideoAttachmentSchema>;

export const MessageAudioAttachmentSchema = z.object({
    url: z.string(),
    gcsUrl: z.string().optional().meta({ description: 'Google Cloud Storage URL for the attachment' }),
    mimeType: z.string().optional(),
    filename: z.string().optional(),
    size: z.number().optional(),
    duration: z.number().optional(),
    performer: z.string().optional(),
    title: z.string().optional(),
}).meta({ ref: 'MessageAudioAttachment' });
export type MessageAudioAttachment = z.infer<typeof MessageAudioAttachmentSchema>;

export const MessageFileAttachmentSchema = z.object({
    url: z.string(),
    gcsUrl: z.string().optional().meta({ description: 'Google Cloud Storage URL for the attachment' }),
    mimeType: z.string().optional(),
    filename: z.string().optional(),
    size: z.number().optional(),
    thumbnailUrl: z.string().optional(),
}).meta({ ref: 'MessageFileAttachment' });
export type MessageFileAttachment = z.infer<typeof MessageFileAttachmentSchema>;

export const MessageLocationAttachmentSchema = z.object({
    url: z.string(),
    gcsUrl: z.string().optional().meta({ description: 'Google Cloud Storage URL for the attachment' }),
    mimeType: z.string().optional(),
    latitude: z.number(),
    longitude: z.number(),
    address: z.string().optional(),
    title: z.string().optional(),
}).meta({ ref: 'MessageLocationAttachment' });
export type MessageLocationAttachment = z.infer<typeof MessageLocationAttachmentSchema>;

export const MessageContactAttachmentSchema = z.object({
    url: z.string(),
    gcsUrl: z.string().optional().meta({ description: 'Google Cloud Storage URL for the attachment' }),
    mimeType: z.string().optional(),
    phoneNumber: z.string(),
    firstName: z.string(),
    lastName: z.string().optional(),
    vcard: z.string().optional(),
}).meta({ ref: 'MessageContactAttachment' });
export type MessageContactAttachment = z.infer<typeof MessageContactAttachmentSchema>;

export const MessageStickerAttachmentSchema = z.object({
    url: z.string(),
    gcsUrl: z.string().optional().meta({ description: 'Google Cloud Storage URL for the attachment' }),
    mimeType: z.string().optional(),
    filename: z.string().optional(),
    size: z.number().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
    isAnimated: z.boolean().optional(),
    isVideo: z.boolean().optional(),
}).meta({ ref: 'MessageStickerAttachment' });
export type MessageStickerAttachment = z.infer<typeof MessageStickerAttachmentSchema>;

export const NativeInboxInternalMessageDataSchema = z.object({
    type: InternalMessageTypeSchema,
    event: z.object({
        type: z.string(),
        timestamp: z.date().optional(),
        actorId: z.string().optional(),
        metadata: z.record(z.string(), z.unknown()).optional(),
    }).optional(),
    relatedEntityIds: z.object({
        conversationId: z.string().optional(),
        contactId: z.string().optional(),
        userId: z.string().optional(),
        previousValue: z.string().optional(),
        newValue: z.string().optional(),
    }).optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
}).meta({ ref: 'NativeInboxInternalMessageData' });
export type NativeInboxInternalMessageData = z.infer<typeof NativeInboxInternalMessageDataSchema>;

export const BaseOmnichannelMessageResponseSchema = z.object({
    _id: createMongoDbIdSchema('Message._id').meta({ description: 'Message ID' }),
    tenantId: createMongoDbIdSchema('Message.tenantId').meta({ description: 'Tenant ID' }),
    conversationId: createMongoDbIdSchema('Message.conversationId').meta({ description: 'Conversation ID' }),
    inboxId: createMongoDbIdSchema('Message.inboxId').meta({ description: 'Inbox ID' }),
    sender: MessageSenderSchema.optional().meta({ description: 'Sender' }),
    direction: MessageDirectionSchema.meta({ description: 'Message direction' }),
    status: MessageStatusSchema.meta({ description: 'Message status' }),
    channel: UnifiedInboxChannelTypeSchema.meta({ description: 'Schema' }),
    text: z.string().optional().meta({ description: 'Message text' }),
    attachedImages: z.array(MessageImageAttachmentSchema).optional().meta({ description: 'Image attachments' }),
    attachedVideos: z.array(MessageVideoAttachmentSchema).optional().meta({ description: 'Video attachments' }),
    attachedAudios: z.array(MessageAudioAttachmentSchema).optional().meta({ description: 'Audio attachments' }),
    attachedFiles: z.array(MessageFileAttachmentSchema).optional().meta({ description: 'File attachments' }),
    attachedLocations: z.array(MessageLocationAttachmentSchema).optional().meta({ description: 'Location attachments' }),
    attachedContacts: z.array(MessageContactAttachmentSchema).optional().meta({ description: 'Contact attachments' }),
    attachedStickers: z.array(MessageStickerAttachmentSchema).optional().meta({ description: 'Sticker attachments' }),
    externalId: z.string().optional().meta({ description: 'External message ID' }),
    metadata: NativeInboxMessageMetadataSchema.optional().meta({ description: 'Additional metadata for the message' }),
    replyToId: z.string().optional().meta({ description: 'Reply to message ID' }),
    visibleForCustomer: z.boolean().meta({ description: 'Whether message is visible for customer' }),
    visibleForAi: z.boolean().meta({ description: 'Whether message is visible for AI' }),
    rawPayload: z.record(z.string(), z.unknown()).optional().meta({ description: 'Raw payload data' }),
    internalData: NativeInboxInternalMessageDataSchema.optional().meta({ description: 'Internal message data' }),
    events: z.array(z.record(z.string(), z.unknown())).optional().meta({ description: 'Raw platform messages data' }),
    createdAt: z.date().meta({ description: 'Creation date' }),
    deletedAt: z.date().optional().meta({ description: 'Deletion date' }),
}).strip().meta({ ref: 'BaseOmnichannelMessageResponse' });
export type BaseOmnichannelMessageResponse = z.infer<typeof BaseOmnichannelMessageResponseSchema>;


export const InboxStatsSchema = z.object({
    totalConversations: z.number().meta({ description: 'Total conversation count' }),
    totalMessagesReceived: z.number().meta({ description: 'Total messages received' }),
    totalMessagesSent: z.number().meta({ description: 'Total messages sent' }),
    avgResponseTimeMinutes: z.number().meta({ description: 'Average response time in minutes' }),
}).strip().meta({ ref: 'InboxStats' });
export type InboxStats = z.infer<typeof InboxStatsSchema>;

export const HandoverDataSchema = z.object({
    handedOverAt: z.date(),
    handedOverBy: z.string(),
    reason: z.string(),
}).meta({ ref: 'HandoverData' });

export const ConversationAiAssignmentSchema = z.object({
    assistantSelectorStrategy: AssistantSelectorStrategySchema.meta({ description: 'Assignment mode' }),
    assistantId: createMongoDbIdSchema('ConversationAiAssignment.assistantId').optional().meta({ description: 'Assistant ID (required when mode=fixed_assistant)' }),
    assistantRole: AssistantRoleSchema,
    businessEntityId: createMongoDbIdSchema('ConversationAiAssignment.businessEntityId').meta({ description: 'Business Entity ID (required when mode=dynamic_latest)' }),
    sendingMessageMode: SendingMessageModeSchema,
    handover: HandoverDataSchema.optional(),
}).meta({ ref: 'ConversationAiAssignment' });
export type ConversationAiAssignment = z.infer<typeof ConversationAiAssignmentSchema>;

export function parseConversationReplyActor(assignment: ConversationAiAssignment | undefined): ConversationReplyActor {
    const isFixedAi = !!(
        assignment &&
        assignment.assistantSelectorStrategy !== AssistantSelectorStrategy.DYNAMIC_LATEST &&
        assignment.assistantId &&
        assignment.assistantRole &&
        !assignment.handover
    );

    const isDynamicAi = !!(
        assignment &&
        assignment.assistantSelectorStrategy === AssistantSelectorStrategy.DYNAMIC_LATEST &&
        assignment.businessEntityId &&
        assignment.assistantRole &&
        !assignment.handover
    );

    return (isFixedAi || isDynamicAi) ? ConversationReplyActor.AI : ConversationReplyActor.HUMAN;
};

export const BaseInboxResultSchema = z.object({
    _id: createMongoDbIdSchema('Inbox._id').meta({ description: 'Inbox ID' }),
    name: z.string().meta({ description: 'Inbox name' }),
    channel: NativeInboxChannelTypeSchema.meta({ description: 'Channel type' }),
    status: InboxStatusSchema.meta({ description: 'Inbox status' }),
    webhookUrl: z.string().optional().meta({ description: 'Webhook URL' }),
    defaultAiReplyAssistantAssignment: ConversationAiAssignmentSchema.optional().meta({ description: 'AI configuration' }),
    businessEntityId: createMongoDbIdSchema('Inbox.businessEntityId').meta({ description: 'Business Entity ID' }),
    createdAt: z.date().meta({ description: 'Creation date' }),
    updatedAt: z.date().optional().meta({ description: 'Update date' }),
}).strip().meta({ ref: 'BaseInboxResult' });
export type BaseInboxResult = z.infer<typeof BaseInboxResultSchema>;







export const LastInboundMessageSchema = z.object({
    text: z.string().optional(),
    createdAt: z.date(),
}).meta({ ref: 'LastInboundMessage' });
export type LastInboundMessage = z.infer<typeof LastInboundMessageSchema>;

export const LastOutboundMessageSchema = z.object({
    text: z.string().optional(),
    createdAt: z.date(),
}).meta({ ref: 'LastOutboundMessage' });
export type LastOutboundMessage = z.infer<typeof LastOutboundMessageSchema>;

export const NativeInboxConversationsSearchSchema = z.object({
    page: z.number().optional().meta({ description: 'Page number (default: 1)' }),
    limit: z.number().optional().meta({ description: 'Items per page (default: 20, max: 100)' }),
    sort: z.string().optional().meta({ description: 'Sort field' }),
    order: SortOrderSchema.optional().meta({ description: 'Sort order' }),
    channel: NativeInboxChannelTypeSchema.optional().meta({ description: 'Filter by channel type' }),
    inboxId: z.string().optional().meta({ description: 'Filter by inbox ID' }),
    dateFrom: z.date().optional().meta({ description: 'Filter conversations from this date (ISO datetime format)' }),
    dateTo: z.date().optional().meta({ description: 'Filter conversations until this date (ISO datetime format)' }),
}).meta({ ref: 'NativeInboxConversationsSearch' });
export type NativeInboxConversationsSearch = z.infer<typeof NativeInboxConversationsSearchSchema>;

export const NativeInboxConversationSchema = z.object({
    _id: createMongoDbIdSchema('Conversation._id').meta({ description: 'Conversation ID' }),
    tenantId: createMongoDbIdSchema('Conversation.tenantId').meta({ description: 'Tenant ID' }),
    inboxId: createMongoDbIdSchema('Conversation.inboxId').meta({ description: 'Inbox ID' }),
    contactId: createMongoDbIdSchema('Conversation.contactId').meta({ description: 'Contact ID' }),
    channel: NativeInboxChannelTypeSchema.meta({ description: 'Channel type' }),
    aiReplyAssistantAssignment: ConversationAiAssignmentSchema.optional().meta({ description: 'AI configuration' }),
    customAttributes: z.record(z.string(), z.unknown()).optional().meta({ description: 'Custom attributes' }),
    externalId: z.string().meta({ description: 'External ID' }),
    lastInboundMessage: LastInboundMessageSchema.optional().meta({ description: 'Last inbound message' }),
    lastOutboundMessage: LastOutboundMessageSchema.optional().meta({ description: 'Last outbound message' }),
    createdAt: z.date().meta({ description: 'Creation date' }),
    updatedAt: z.date().optional().meta({ description: 'Update date' }),
    contact: NativeInboxContactSchema.meta({ description: 'Contact information' }),
    replyActor: ConversationReplyActorSchema.meta({ description: 'Computed: who is responsible for replying (ai/human)' }),
}).strip().meta({ ref: 'NativeInboxConversation' });
export type NativeInboxConversationDto = z.infer<typeof NativeInboxConversationSchema> & { replyActor: ConversationReplyActor };

export const NativeInboxConversationsResponseSchema = z.object({
    conversations: z.array(NativeInboxConversationSchema),
    pagination: z.object({
        total: z.number().meta({ description: 'Total items' }),
        totalPages: z.number().meta({ description: 'Total pages' }),
    }).meta({ description: 'Pagination info' }),
}).meta({ ref: 'NativeInboxConversationsResponse' });
export type NativeInboxConversationsResponse = z.infer<typeof NativeInboxConversationsResponseSchema>;

export const ProcessIncomingMessageResultSchema = z.object({
    success: z.boolean().meta({ description: 'Whether the message was processed successfully' }),
    conversation: NativeInboxConversationSchema.optional().meta({ description: 'The conversation object' }),
    contact: NativeInboxContactSchema.optional().meta({ description: 'The contact object' }),
    messageId: z.union([z.string(), z.number()]).optional().meta({ description: 'The message ID from the platform' }),
}).strip().meta({ ref: 'ProcessIncomingMessageResult' });
export type ProcessIncomingMessageResult = z.infer<typeof ProcessIncomingMessageResultSchema>;

export const ContactProfileUpdateSchema = z.object({
    name: z.string().optional().meta({ description: 'Contact name' }),
    avatarUrl: z.string().optional().meta({ description: 'Avatar URL' }),
    email: z.string().optional().meta({ description: 'Email address' }),
    phone: z.string().optional().meta({ description: 'Phone number' }),
    username: z.string().optional().meta({ description: 'Username' }),
}).strip().meta({ ref: 'ContactProfileUpdate' });
export type ContactProfileUpdate = z.infer<typeof ContactProfileUpdateSchema>;

export const UpdateContactCustomAttributesSchema = z.object({
    attributes: z.record(z.string(), z.unknown()).meta({ description: 'Custom attributes to merge onto the contact' }),
}).meta({ ref: 'UpdateContactCustomAttributes' });
export type UpdateContactCustomAttributes = z.infer<typeof UpdateContactCustomAttributesSchema>;

export const UpdateConversationCustomAttributesSchema = z.object({
    attributes: z.record(z.string(), z.unknown()).meta({ description: 'Custom attributes to merge onto the conversation' }),
}).meta({ ref: 'UpdateConversationCustomAttributes' });
export type UpdateConversationCustomAttributes = z.infer<typeof UpdateConversationCustomAttributesSchema>;

export const MessageContentSchema = z.object({
    text: z.string().optional().meta({ description: 'Message text content' }),
    attachments: z.array(MessageImageAttachmentSchema).optional().meta({ description: 'Message attachments' }),
    externalId: z.string().optional().meta({ description: 'External message ID from the platform' }),
}).strip().meta({ ref: 'MessageContent' });
export type MessageContent = z.infer<typeof MessageContentSchema>;

export const OutgoingMessageContentSchema = z.object({
    text: z.string().optional().meta({ description: 'Message text content' }),
    attachments: z.array(MessageImageAttachmentSchema).optional().meta({ description: 'Message attachments' }),
    attachmentUrl: z.string().optional().meta({ description: 'Single attachment URL' }),
    attachmentType: NativeInboxAttachmentTypeSchema.optional().meta({ description: 'Type of single attachment' }),
    contentType: z.string().optional().meta({ description: 'Message content type' }),
    replyToMessageId: z.union([z.string(), z.number()]).optional().meta({ description: 'Message ID to reply to' }),
    parseMode: ParseModeSchema.optional().meta({ description: 'Parse mode for text' }),
    disableWebPagePreview: z.boolean().optional().meta({ description: 'Disable web page preview in message' }),
}).strip().meta({ ref: 'OutgoingMessageContent' });
export type OutgoingMessageContent = z.infer<typeof OutgoingMessageContentSchema>;

/**
 * Assistant Inboxes Response schema
 * Returns all inboxes (bridges and native) assigned to an assistant
 */
export const AssistantInboxesResponseSchema = z.object({
    assistantId: z.string().meta({ description: 'Assistant ID' }),
    bridgeInboxes: z.array(BaseInboxBridgeSchema).meta({ description: 'Bridge (Chatwoot) inboxes assigned to this assistant' }),
    nativeInboxes: z.array(BaseInboxResultSchema).meta({ description: 'Native inboxes assigned to this assistant' }),
}).strip().meta({ ref: 'AssistantInboxesResponse' });
export type AssistantInboxesResponse = z.infer<typeof AssistantInboxesResponseSchema>;
