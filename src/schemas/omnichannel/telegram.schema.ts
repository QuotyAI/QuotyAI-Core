import { z } from 'zod';
import { MongoDbIdParamSchema } from '../common.schema.js';
import {
    ConversationAiAssignmentSchema,
    BaseInboxResultSchema,
    BaseOmnichannelMessageResponseSchema,
} from './native-inbox-common.schema.js';
import {
    TelegramTokenStatusSchema,
    TelegramChatTypeSchema,
    TelegramMessageTypeSchema,
    ParseModeSchema,
} from '../enums.schema.js';

// =============================================================================
// CORE TELEGRAM ENTITIES - Basic Telegram API objects
// =============================================================================

export const TelegramUserSchema = z.object({
    id: z.number().or(z.nan()),
    first_name: z.string(),
    last_name: z.string().optional(),
    username: z.string().optional(),
    language_code: z.string().optional(),
    is_bot: z.boolean().optional(),
}).meta({ ref: 'TelegramUser' });
export type TelegramUser = z.infer<typeof TelegramUserSchema>;

export const TelegramChatSchema = z.object({
    id: z.number(),
    type: TelegramChatTypeSchema,
    title: z.string().optional(),
    first_name: z.string().optional(),
    last_name: z.string().optional(),
    username: z.string().optional(),
    is_forum: z.boolean().optional(),
    is_direct_messages: z.boolean().optional(),
}).meta({ ref: 'TelegramChat' });
export type TelegramChat = z.infer<typeof TelegramChatSchema>;

export const TelegramPhotoSizeSchema = z.object({
    file_id: z.string(),
    file_unique_id: z.string(),
    width: z.number(),
    height: z.number(),
    file_size: z.number().optional(),
}).meta({ ref: 'TelegramPhotoSize' });
export type TelegramPhotoSize = z.infer<typeof TelegramPhotoSizeSchema>;

export const TelegramDocumentSchema = z.object({
    file_id: z.string(),
    file_unique_id: z.string(),
    thumbnail: TelegramPhotoSizeSchema.optional(),
    file_name: z.string().optional(),
    mime_type: z.string().optional(),
    file_size: z.number().optional(),
}).meta({ ref: 'TelegramDocument' });
export type TelegramDocument = z.infer<typeof TelegramDocumentSchema>;

export const TelegramVideoSchema = z.object({
    file_id: z.string(),
    file_unique_id: z.string(),
    width: z.number(),
    height: z.number(),
    duration: z.number(),
    thumbnail: TelegramPhotoSizeSchema.optional(),
    mime_type: z.string().optional(),
    file_size: z.number().optional(),
}).meta({ ref: 'TelegramVideo' });
export type TelegramVideo = z.infer<typeof TelegramVideoSchema>;

export const TelegramAudioSchema = z.object({
    file_id: z.string(),
    file_unique_id: z.string(),
    duration: z.number(),
    performer: z.string().optional(),
    title: z.string().optional(),
    mime_type: z.string().optional(),
    file_size: z.number().optional(),
}).meta({ ref: 'TelegramAudio' });
export type TelegramAudio = z.infer<typeof TelegramAudioSchema>;

export const TelegramLocationSchema = z.object({
    latitude: z.number(),
    longitude: z.number(),
}).meta({ ref: 'TelegramLocation' });
export type TelegramLocation = z.infer<typeof TelegramLocationSchema>;

export const TelegramMessageContactSchema = z.object({
    phone_number: z.string(),
    first_name: z.string(),
    last_name: z.string().optional(),
    user_id: z.number().optional(),
    vcard: z.string().optional(),
}).meta({ ref: 'TelegramMessageContact' });
export type TelegramMessageContact = z.infer<typeof TelegramMessageContactSchema>;

export const TelegramStickerSchema = z.object({
    file_id: z.string(),
    file_unique_id: z.string(),
    type: z.string(),
    width: z.number(),
    height: z.number(),
    is_animated: z.boolean(),
    is_video: z.boolean(),
    thumbnail: TelegramPhotoSizeSchema.optional(),
    emoji: z.string().optional(),
    set_name: z.string().optional(),
}).meta({ ref: 'TelegramSticker' });
export type TelegramSticker = z.infer<typeof TelegramStickerSchema>;

// =============================================================================
// WEBHOOK UPDATE OBJECTS - Incoming Telegram webhook payloads
// =============================================================================

/**
 * Telegram Successful Payment - received when a payment is completed
 */
export const TelegramSuccessfulPaymentSchema = z.object({
    currency: z.string(),
    total_amount: z.number(),
    invoice_payload: z.string(),
    shipping_option_id: z.string().optional(),
    order_info: z.record(z.string(), z.unknown()).optional(),
    telegram_payment_charge_id: z.string().optional(),
    provider_payment_charge_id: z.string().optional(),
}).meta({ ref: 'TelegramSuccessfulPayment' });
export type TelegramSuccessfulPayment = z.infer<typeof TelegramSuccessfulPaymentSchema>;

export const TelegramWebhookMessageSchema = z.object({
    message_id: z.number(),
    message_thread_id: z.number().optional(),
    from: TelegramUserSchema,
    chat: TelegramChatSchema,
    date: z.number(),
    business_connection_id: z.string().optional(),
    is_topic_message: z.boolean().optional(),
    is_automatic_forward: z.boolean().optional(),
    text: z.string().optional(),
    photo: z.array(TelegramPhotoSizeSchema).optional(),
    video: TelegramVideoSchema.optional(),
    audio: TelegramAudioSchema.optional(),
    voice: TelegramAudioSchema.optional(),
    document: TelegramDocumentSchema.optional(),
    location: TelegramLocationSchema.optional(),
    contact: TelegramMessageContactSchema.optional(),
    sticker: TelegramStickerSchema.optional(),
    caption: z.string().optional(),
    reply_to_message: z.record(z.string(), z.unknown()).optional(),
    reply_to_checklist_task_id: z.number().optional(),
    is_paid_post: z.boolean().optional(),
    successful_payment: TelegramSuccessfulPaymentSchema.optional(),
}).meta({ ref: 'TelegramWebhookMessage' });
export type TelegramWebhookMessage = z.infer<typeof TelegramWebhookMessageSchema>;

export const TelegramInlineQuerySchema = z.object({
    id: z.string(),
    from: TelegramUserSchema,
    query: z.string(),
    offset: z.string(),
    chat_type: z.string().optional(),
    chat_instance: z.string().optional(),
}).meta({ ref: 'TelegramInlineQuery' });
export type TelegramInlineQuery = z.infer<typeof TelegramInlineQuerySchema>;

// =============================================================================
// CHAT MANAGEMENT OBJECTS - Chat member and admin events
// =============================================================================

export const TelegramChatMemberUserSchema = z.object({
    user: TelegramUserSchema,
    status: z.string(),
    until_date: z.number().optional(),
    can_be_edited: z.boolean().optional(),
    can_post_messages: z.boolean().optional(),
    can_edit_messages: z.boolean().optional(),
    can_delete_messages: z.boolean().optional(),
    can_restrict_members: z.boolean().optional(),
    can_promote_members: z.boolean().optional(),
    can_change_info: z.boolean().optional(),
    can_invite_users: z.boolean().optional(),
    can_pin_messages: z.boolean().optional(),
    can_manage_topics: z.boolean().optional(),
    is_member: z.boolean().optional(),
    can_send_messages: z.boolean().optional(),
    can_send_media_messages: z.boolean().optional(),
    can_send_polls: z.boolean().optional(),
    can_send_other_messages: z.boolean().optional(),
    can_add_web_page_previews: z.boolean().optional(),
}).meta({ ref: 'TelegramChatMemberUser' });
export type TelegramChatMemberUser = z.infer<typeof TelegramChatMemberUserSchema>;

export const TelegramChatMemberUpdatedSchema = z.object({
    chat: TelegramChatSchema,
    from: TelegramUserSchema,
    date: z.number(),
    old_chat_member: TelegramChatMemberUserSchema,
    new_chat_member: TelegramChatMemberUserSchema,
    invite_link: z.record(z.string(), z.unknown()).optional(),
}).meta({ ref: 'TelegramChatMemberUpdated' });
export type TelegramChatMemberUpdated = z.infer<typeof TelegramChatMemberUpdatedSchema>;

export const TelegramChatJoinRequestSchema = z.object({
    chat: TelegramChatSchema,
    from: TelegramUserSchema,
    date: z.number(),
    bio: z.string().optional(),
    invite_link: z.record(z.string(), z.unknown()).optional(),
}).meta({ ref: 'TelegramChatJoinRequest' });
export type TelegramChatJoinRequest = z.infer<typeof TelegramChatJoinRequestSchema>;

export const TelegramChatBoostSchema = z.object({
    chat: TelegramChatSchema,
    boost: z.record(z.string(), z.unknown()),
}).meta({ ref: 'TelegramChatBoost' });
export type TelegramChatBoost = z.infer<typeof TelegramChatBoostSchema>;

// =============================================================================
// OTHER UPDATE OBJECTS - Various Telegram update types
// =============================================================================

export const TelegramPollAnswerSchema = z.object({
    poll_id: z.string(),
    user: TelegramUserSchema,
    option_ids: z.array(z.number()),
}).meta({ ref: 'TelegramPollAnswer' });
export type TelegramPollAnswer = z.infer<typeof TelegramPollAnswerSchema>;

export const TelegramMessageReactionSchema = z.object({
    chat: TelegramChatSchema,
    message_id: z.number(),
    date: z.number(),
    user: TelegramUserSchema.optional(),
    actor_chat: TelegramChatSchema.optional(),
    reactions: z.array(z.record(z.string(), z.unknown())),
}).meta({ ref: 'TelegramMessageReaction' });
export type TelegramMessageReaction = z.infer<typeof TelegramMessageReactionSchema>;

export const TelegramMessageReactionCountSchema = z.object({
    chat: TelegramChatSchema,
    message_id: z.number(),
    date: z.number(),
    reactions: z.array(z.record(z.string(), z.unknown())),
}).meta({ ref: 'TelegramMessageReactionCount' });
export type TelegramMessageReactionCount = z.infer<typeof TelegramMessageReactionCountSchema>;

export const TelegramDeletedBusinessMessagesSchema = z.object({
    chat: TelegramChatSchema,
    message_ids: z.array(z.number()),
    business_connection_id: z.string(),
}).meta({ ref: 'TelegramDeletedBusinessMessages' });
export type TelegramDeletedBusinessMessages = z.infer<typeof TelegramDeletedBusinessMessagesSchema>;

export const TelegramChosenInlineResultSchema = z.object({
    result_id: z.string(),
    from: TelegramUserSchema,
    query: z.string(),
}).meta({ ref: 'TelegramChosenInlineResult' });
export type TelegramChosenInlineResult = z.infer<typeof TelegramChosenInlineResultSchema>;

export const TelegramShippingQuerySchema = z.object({
    id: z.string(),
    from: TelegramUserSchema,
    invoice_payload: z.string(),
    shipping_address: z.record(z.string(), z.unknown()),
}).meta({ ref: 'TelegramShippingQuery' });
export type TelegramShippingQuery = z.infer<typeof TelegramShippingQuerySchema>;

export const TelegramPreCheckoutQuerySchema = z.object({
    id: z.string(),
    from: TelegramUserSchema,
    currency: z.string(),
    total_amount: z.number(),
    invoice_payload: z.string(),
    shipping_option_id: z.string().optional(),
    order_info: z.record(z.string(), z.unknown()).optional(),
}).meta({ ref: 'TelegramPreCheckoutQuery' });
export type TelegramPreCheckoutQuery = z.infer<typeof TelegramPreCheckoutQuerySchema>;

export const TelegramPurchasedPaidMediaSchema = z.object({
    type: z.string(),
    paid_media: z.array(z.record(z.string(), z.unknown())),
    from: TelegramUserSchema,
    invoice_payload: z.string().optional(),
}).meta({ ref: 'TelegramPurchasedPaidMedia' });
export type TelegramPurchasedPaidMedia = z.infer<typeof TelegramPurchasedPaidMediaSchema>;

// =============================================================================
// TELEGRAM UPDATE - Complete update wrapper
// =============================================================================

export const TelegramUpdateSchema = z.object({
    update_id: z.number(),
    message: TelegramWebhookMessageSchema.optional(),
    edited_message: TelegramWebhookMessageSchema.optional(),
    channel_post: TelegramWebhookMessageSchema.optional(),
    edited_channel_post: TelegramWebhookMessageSchema.optional(),
    inline_query: TelegramInlineQuerySchema.optional(),
    business_message: TelegramWebhookMessageSchema.optional(),
    edited_business_message: TelegramWebhookMessageSchema.optional(),
    deleted_business_messages: TelegramDeletedBusinessMessagesSchema.optional(),
    message_reaction: TelegramMessageReactionSchema.optional(),
    message_reaction_count: TelegramMessageReactionCountSchema.optional(),
    chosen_inline_result: TelegramChosenInlineResultSchema.optional(),
    shipping_query: TelegramShippingQuerySchema.optional(),
    pre_checkout_query: TelegramPreCheckoutQuerySchema.optional(),
    purchased_paid_media: TelegramPurchasedPaidMediaSchema.optional(),
    poll: z.record(z.string(), z.unknown()).optional(),
    poll_answer: TelegramPollAnswerSchema.optional(),
    my_chat_member: TelegramChatMemberUpdatedSchema.optional(),
    chat_member: TelegramChatMemberUpdatedSchema.optional(),
    chat_join_request: TelegramChatJoinRequestSchema.optional(),
    chat_boost: TelegramChatBoostSchema.optional(),
    removed_chat_boost: TelegramChatBoostSchema.optional(),
}).meta({ ref: 'TelegramUpdate' });
export type TelegramUpdate = z.infer<typeof TelegramUpdateSchema>;

// =============================================================================
// BOT INFO - Telegram bot information
// =============================================================================

export const TelegramBotInfoSchema = z.object({
    id: z.number(),
    firstName: z.string(),
    username: z.string(),
    canJoinGroups: z.boolean().optional(),
    canReadAllGroupMessages: z.boolean().optional(),
    supportsInlineQueries: z.boolean().optional(),
    canConnectToBusiness: z.boolean().optional(),
    hasMainWebApp: z.boolean().optional(),
    hasTopicsEnabled: z.boolean().optional(),
}).strip().meta({ ref: 'TelegramBotInfo' });
export type TelegramBotInfo = z.infer<typeof TelegramBotInfoSchema>;

// =============================================================================
// AUTH & STATUS - Authentication and health check schemas
// =============================================================================

export const TelegramAuthResultSchema = z.object({
    success: z.boolean(),
    botInfo: TelegramBotInfoSchema.optional(),
    tokenStatus: TelegramTokenStatusSchema,
    error: z.string().optional(),
}).strip().meta({ ref: 'TelegramAuthResult' });
export type TelegramAuthResult = z.infer<typeof TelegramAuthResultSchema>;

export const TelegramTokenStatusResponseSchema = z.object({
    isValid: z.boolean(),
    botInfo: TelegramBotInfoSchema.optional(),
    error: z.string().optional(),
}).strip().meta({ ref: 'TelegramTokenStatusResponse' });
export type TelegramTokenStatusResponse = z.infer<typeof TelegramTokenStatusResponseSchema>;

export const TelegramWebhookStatusSchema = z.object({
    isConfigured: z.boolean(),
    url: z.string().optional(),
    lastWebhookReceivedAt: z.date().optional(),
    pendingUpdateCount: z.number().optional(),
    error: z.string().optional(),
}).strip().meta({ ref: 'TelegramWebhookStatus' });
export type TelegramWebhookStatus = z.infer<typeof TelegramWebhookStatusSchema>;

export const TelegramInboxHealthStatusSchema = z.object({
    status: z.string(),
    token: TelegramTokenStatusResponseSchema,
    webhook: TelegramWebhookStatusSchema,
    apiConnectivity: z.boolean(),
    lastCheckedAt: z.date(),
    issues: z.array(z.string()).optional(),
}).strip().meta({ ref: 'TelegramInboxHealthStatus' });
export type TelegramInboxHealthStatus = z.infer<typeof TelegramInboxHealthStatusSchema>;

// =============================================================================
// INBOX RESULT - Inbox-specific result schemas
// =============================================================================

export const TelegramInboxResultSchema = BaseInboxResultSchema.extend({
    botId: z.number().meta({ description: 'Telegram Bot ID' }),
    botUsername: z.string().meta({ description: 'Telegram Bot username' }),
    botFirstName: z.string().meta({ description: 'Telegram Bot first name' }),
    webhookConfigured: z.boolean().meta({ description: 'Whether webhook is configured' }),
}).strip().meta({ ref: 'TelegramInboxResult' });
export type TelegramInboxResult = z.infer<typeof TelegramInboxResultSchema>;

// =============================================================================
// OPERATION RESULTS - Result schemas for various operations
// =============================================================================

export const TelegramWebhookStatusResultSchema = z.object({
    isConfigured: z.boolean(),
    url: z.string().optional(),
    lastWebhookReceivedAt: z.date().optional(),
    pendingUpdateCount: z.number().optional(),
    error: z.string().optional(),
}).strip().meta({ ref: 'TelegramWebhookStatusResult' });
export type TelegramWebhookStatusResult = z.infer<typeof TelegramWebhookStatusResultSchema>;

export const UpdateTelegramWebhookUrlResultSchema = z.object({
    success: z.boolean(),
    inboxId: z.string(),
    previousWebhookUrl: z.string().optional(),
    newWebhookUrl: z.string().optional(),
    webhookConfigured: z.boolean().optional(),
    error: z.string().optional(),
}).strip().meta({ ref: 'UpdateTelegramWebhookUrlResult' });
export type UpdateTelegramWebhookUrlResult = z.infer<typeof UpdateTelegramWebhookUrlResultSchema>;

export const SendTelegramMessageResultSchema = z.object({
    success: z.boolean(),
    messageId: z.string().optional(),
    chatId: z.string().optional(),
    error: z.string().optional(),
    errorMessage: z.string().optional().meta({ description: 'Error message if failed' }),
}).strip().meta({ ref: 'SendTelegramMessageResult' });
export type SendTelegramMessageResult = z.infer<typeof SendTelegramMessageResultSchema>;

export const DeleteTelegramInboxResultSchema = z.object({
    success: z.boolean(),
    inboxId: z.string(),
    archivedConversations: z.number().optional(),
    error: z.string().optional(),
}).strip().meta({ ref: 'DeleteTelegramInboxResult' });
export type DeleteTelegramInboxResult = z.infer<typeof DeleteTelegramInboxResultSchema>;

// =============================================================================
// INPUT SCHEMAS - Request/validation schemas for creating and updating resources
// =============================================================================

export const ValidateTelegramBotTokenSchema = z.object({
    botToken: z.string().min(1).meta({ description: 'Telegram bot token' }),
}).meta({ ref: 'ValidateTelegramBotToken' });
export type ValidateTelegramBotToken = z.infer<typeof ValidateTelegramBotTokenSchema>;

export const CreateTelegramInboxSchema = z.object({
    telegramApiToken: z.string().min(1).meta({ description: 'Telegram API token' }),
    name: z.string().optional().meta({ description: 'Inbox name' }),
    apiKeyId: z.string().optional().meta({ description: 'API key ID' }),
    defaultAiReplyAssistantAssignment: ConversationAiAssignmentSchema.optional().meta({ description: 'AI configuration' }),
    businessEntityId: MongoDbIdParamSchema.optional().meta({ description: 'Business Entity ID' })
}).meta({ ref: 'CreateTelegramInbox' });
export type CreateTelegramInbox = z.infer<typeof CreateTelegramInboxSchema>;

export const SendTelegramTestMessageSchema = z.object({
    chatId: z.string().meta({ description: 'Telegram chat ID' }),
    messageText: z.string().meta({ description: 'Test message text' }),
}).meta({ ref: 'SendTelegramTestMessage' });
export type SendTelegramTestMessage = z.infer<typeof SendTelegramTestMessageSchema>;

export const SendTelegramMessageSchema = z.object({
    text: z.string().min(1).meta({ description: 'Message text' }),
    replyToMessageId: z.number().optional().meta({ description: 'Reply to message ID' }),
    disableWebPagePreview: z.boolean().optional().meta({ description: 'Disable web page preview' }),
    parseMode: ParseModeSchema.optional().meta({ description: 'Parse mode' }),
}).meta({ ref: 'SendTelegramMessage' });

export const UpdateTelegramWebhookUrlSchema = z.object({
    webhookUrl: z.url().meta({ description: 'Webhook URL' }),
    secretToken: z.string().optional().meta({ description: 'Secret token for webhook' }),
}).meta({ ref: 'UpdateTelegramWebhookUrl' });
export type UpdateTelegramWebhookUrl = z.infer<typeof UpdateTelegramWebhookUrlSchema>;

// =============================================================================
// PARAM SCHEMAS - Parameter schemas for API routes
// =============================================================================

export const TelegramBotParamsSchema = z.object({
    inboxId: z.string().meta({ description: 'Telegram Inbox ID' }),
}).meta({ ref: 'TelegramBotParams' });
export type TelegramBotParams = z.infer<typeof TelegramBotParamsSchema>;

export const TelegramConversationsParamsSchema = z.object({
    inboxId: z.string().meta({ description: 'Telegram Inbox ID' }),
}).meta({ ref: 'TelegramConversationsParams' });

export const TelegramConversationParamsSchema = z.object({
    inboxId: z.string().meta({ description: 'Telegram Inbox ID' }),
    conversationId: z.string().meta({ description: 'Conversation ID' }),
}).meta({ ref: 'TelegramConversationParams' });

// =============================================================================
// QUERY SCHEMAS - Query parameter schemas for listing resources
// =============================================================================

export const GetTelegramInboxesQuerySchema = z.object({
    includeStats: z.boolean().optional().meta({ description: 'Include message statistics' }),
    checkHealth: z.boolean().optional().meta({ description: 'Check real-time health status' }),
    businessEntityId: MongoDbIdParamSchema.optional().meta({ description: 'Filter by Business Entity ID' }),
}).meta({ ref: 'GetTelegramInboxesQuery' });

export const GetTelegramConversationsQuerySchema = z.object({
    isHandedOver: z.boolean().optional().meta({ description: 'Filter by handover state' }),
    limit: z.number().optional().default(20).meta({ description: 'Number of results to return' }),
    offset: z.number().optional().default(0).meta({ description: 'Offset for pagination' }),
}).meta({ ref: 'GetTelegramConversationsQuery' });

export const GetTelegramMessagesQuerySchema = z.object({
    limit: z.number().optional().default(50).meta({ description: 'Number of results to return' }),
    before: z.string().optional().meta({ description: 'Get messages before this message ID' }),
}).meta({ ref: 'GetTelegramMessagesQuery' });

// =============================================================================
// RESPONSE SCHEMAS - Response schemas for API endpoints
// =============================================================================

export const TelegramMessageResponseSchema = BaseOmnichannelMessageResponseSchema.extend({
    events: z.array(z.union([TelegramWebhookMessageSchema])).optional().meta({ description: 'Raw Telegram messages and events data' }),
    messageId: z.number().optional().meta({ description: 'Telegram message ID' }),
    updateId: z.number().optional().meta({ description: 'Telegram update ID' }),
}).strip().meta({ ref: 'TelegramMessageResponse' });
export type TelegramMessageResponse = z.infer<typeof TelegramMessageResponseSchema>;
