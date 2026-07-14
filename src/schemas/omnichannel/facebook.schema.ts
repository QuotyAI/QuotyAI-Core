import { z } from 'zod';
import { MongoDbIdParamSchema } from '../common.schema.js';
import { FacebookTokenStatusSchema, FacebookAttachmentTypeSchema, NativeInboxAttachmentTypeSchema } from '../enums.schema.js';
import {
    ConversationAiAssignmentSchema,
    InboxStatsSchema,
    BaseInboxResultSchema,
    BaseOmnichannelMessageResponseSchema,
} from './native-inbox-common.schema.js';
import { InboxHealthLevelSchema, InboxStatusSchema } from '../enums.schema.js';

// =============================================================================
// ENUMS
// =============================================================================

// =============================================================================
// PAGE / TOKEN INFO
// =============================================================================

export const FacebookPageSchema = z.object({
    pageId: z.string().meta({ description: 'Facebook Page ID' }),
    pageName: z.string().meta({ description: 'Facebook Page name' }),
    pictureUrl: z.string().optional().meta({ description: 'Page picture URL' }),
    category: z.string().optional().meta({ description: 'Page category' }),
}).meta({ ref: 'FacebookPage' });
export type FacebookPage = z.infer<typeof FacebookPageSchema>;

export const FacebookPageAccessTokenSchema = z.object({
    pageId: z.string().meta({ description: 'Facebook Page ID' }),
    accessToken: z.string().meta({ description: 'Page access token' }),
}).meta({ ref: 'FacebookPageAccessToken' });
export type FacebookPageAccessToken = z.infer<typeof FacebookPageAccessTokenSchema>;

export const FacebookEngagementSchema = z.object({
    week: z.number().meta({ description: 'Weekly engagement count' }),
    month: z.number().meta({ description: 'Monthly engagement count' }),
}).meta({ ref: 'FacebookEngagement' });
export type FacebookEngagement = z.infer<typeof FacebookEngagementSchema>;

export const FacebookPageInfoSchema = z.object({
    pageId: z.string().meta({ description: 'Facebook Page ID' }),
    pageName: z.string().meta({ description: 'Facebook Page name' }),
    category: z.string().optional().meta({ description: 'Page category' }),
    pictureUrl: z.string().optional().meta({ description: 'Page picture URL' }),
    followersCount: z.number().optional().meta({ description: 'Number of followers' }),
    likesCount: z.number().optional().meta({ description: 'Number of likes' }),
    engagement: FacebookEngagementSchema.optional().meta({ description: 'Page engagement data' }),
}).meta({ ref: 'FacebookPageInfo' });
export type FacebookPageInfo = z.infer<typeof FacebookPageInfoSchema>;

// =============================================================================
// AUTHENTICATION / OAUTH
// =============================================================================

export const ExchangeFacebookAuthCodeSchema = z.object({
    code: z.string().meta({ description: 'OAuth authorization code' }),
    redirectUri: z.string().meta({ description: 'Redirect URI used during OAuth' }),
}).meta({ ref: 'ExchangeFacebookAuthCode' });
export type ExchangeFacebookAuthCode = z.infer<typeof ExchangeFacebookAuthCodeSchema>;

export const FacebookAuthResultSchema = z.object({
    success: z.boolean().meta({ description: 'Whether authentication succeeded' }),
    pages: z.array(FacebookPageSchema).optional().meta({ description: 'List of Facebook pages' }),
    pageAccessTokens: z.array(FacebookPageAccessTokenSchema).optional().meta({ description: 'Page access tokens' }),
    tokenStatus: FacebookTokenStatusSchema.meta({ description: 'Token validity status' }),
    tokenExpiresAt: z.string().optional().meta({ description: 'Token expiration time' }),
    error: z.string().optional().meta({ description: 'Error message if failed' }),
}).strip().meta({ ref: 'FacebookAuthResult' });
export type FacebookAuthResult = z.infer<typeof FacebookAuthResultSchema>;

export const FacebookTokenStatusResponseSchema = z.object({
    isValid: z.boolean().meta({ description: 'Whether token is valid' }),
    expiresAt: z.string().optional().meta({ description: 'Token expiration time' }),
    daysUntilExpiration: z.number().optional().meta({ description: 'Days until token expires' }),
    scopes: z.array(z.string()).optional().meta({ description: 'Token scopes' }),
    permissions: z.array(z.string()).optional().meta({ description: 'Token permissions' }),
    error: z.string().optional().meta({ description: 'Error message if invalid' }),
}).strip().meta({ ref: 'FacebookTokenStatusResponse' });
export type FacebookTokenStatusResponse = z.infer<typeof FacebookTokenStatusResponseSchema>;

// =============================================================================
// INBOX MANAGEMENT
// =============================================================================

export const CreateFacebookInboxSchema = z.object({
    pageId: z.string().meta({ description: 'Facebook Page ID' }),
    pageAccessToken: z.string().meta({ description: 'Page Access Token' }),
    name: z.string().optional().meta({ description: 'Inbox name' }),
    apiKeyId: z.string().optional().meta({ description: 'API Key ID for AI features' }),
    defaultAiReplyAssistantAssignment: ConversationAiAssignmentSchema.optional().meta({ description: 'AI configuration' }),
    businessEntityId: MongoDbIdParamSchema.optional().meta({ description: 'Business Entity ID' })
}).meta({ ref: 'CreateFacebookInbox' });
export type CreateFacebookInbox = z.infer<typeof CreateFacebookInboxSchema>;

export const ReconnectFacebookInboxSchema = z.object({
    pageAccessToken: z.string().meta({ description: 'New page access token' }),
}).meta({ ref: 'ReconnectFacebookInbox' });
export type ReconnectFacebookInbox = z.infer<typeof ReconnectFacebookInboxSchema>;

export const UpdateFacebookWebhookUrlSchema = z.object({
    webhookUrl: z.url().meta({ description: 'Webhook URL' }),
    secretToken: z.string().optional().meta({ description: 'Secret token for webhook' }),
}).meta({ ref: 'UpdateFacebookWebhookUrl' });
export type UpdateFacebookWebhookUrl = z.infer<typeof UpdateFacebookWebhookUrlSchema>;

export const FacebookInboxResultSchema = BaseInboxResultSchema.extend({
    pageId: z.string().meta({ description: 'Facebook Page ID' }),
    pageName: z.string().meta({ description: 'Facebook Page name' }),
    webhooksSubscribed: z.boolean().meta({ description: 'Whether webhooks are subscribed' }),
}).strip().meta({ ref: 'FacebookInboxResult' });
export type FacebookInboxResult = z.infer<typeof FacebookInboxResultSchema>;

// =============================================================================
// HEALTH / STATUS
// =============================================================================

export const FacebookWebhookStatusSchema = z.object({
    isConfigured: z.boolean().meta({ description: 'Whether webhook is configured' }),
    subscribedFields: z.array(z.string()).optional().meta({ description: 'Subscribed webhook fields' }),
    subscribedApps: z.array(z.any()).optional().meta({ description: 'Raw subscribed apps response from Facebook' }),
    lastWebhookReceivedAt: z.string().optional().meta({ description: 'Last webhook received time' }),
    rawResponse: z.any().optional().meta({ description: 'Raw Facebook API response for debugging' }),
    error: z.string().optional().meta({ description: 'Error message if failed' }),
}).strip().meta({ ref: 'FacebookWebhookStatus' });
export type FacebookWebhookStatus = z.infer<typeof FacebookWebhookStatusSchema>;

export const FacebookInboxHealthStatusSchema = z.object({
    status: InboxHealthLevelSchema.meta({ description: 'Health status level' }),
    token: FacebookTokenStatusResponseSchema.meta({ description: 'Token status' }),
    webhook: FacebookWebhookStatusSchema.meta({ description: 'Webhook status' }),
    apiConnectivity: z.boolean().meta({ description: 'API connectivity status' }),
    lastCheckedAt: z.string().meta({ description: 'Last health check time' }),
    issues: z.array(z.string()).optional().meta({ description: 'List of issues' }),
}).strip().meta({ ref: 'FacebookInboxHealthStatus' });
export type FacebookInboxHealthStatus = z.infer<typeof FacebookInboxHealthStatusSchema>;

// =============================================================================
// OPERATION RESULTS
// =============================================================================

export const ReconnectFacebookInboxResultSchema = z.object({
    success: z.boolean().meta({ description: 'Whether reconnection succeeded' }),
    inboxId: z.string().meta({ description: 'Inbox ID' }),
    platformIdentifier: z.string().optional().meta({ description: 'Platform identifier' }),
    error: z.string().optional().meta({ description: 'Error message if failed' }),
}).strip().meta({ ref: 'ReconnectFacebookInboxResult' });
export type ReconnectFacebookInboxResult = z.infer<typeof ReconnectFacebookInboxResultSchema>;

export const RefreshFacebookTokenResultSchema = z.object({
    success: z.boolean().meta({ description: 'Whether token refresh succeeded' }),
    expiresAt: z.string().optional().meta({ description: 'New token expiration time' }),
    error: z.string().optional().meta({ description: 'Error message if failed' }),
}).strip().meta({ ref: 'RefreshFacebookTokenResult' });
export type RefreshFacebookTokenResult = z.infer<typeof RefreshFacebookTokenResultSchema>;

export const DeleteFacebookInboxResultSchema = z.object({
    success: z.boolean().meta({ description: 'Whether deletion succeeded' }),
    inboxId: z.string().meta({ description: 'Inbox ID' }),
    archivedConversations: z.number().optional().meta({ description: 'Number of archived conversations' }),
    error: z.string().optional().meta({ description: 'Error message if failed' }),
}).strip().meta({ ref: 'DeleteFacebookInboxResult' });
export type DeleteFacebookInboxResult = z.infer<typeof DeleteFacebookInboxResultSchema>;

export const UpdateFacebookWebhookUrlResultSchema = z.object({
    success: z.boolean().meta({ description: 'Whether webhook URL update succeeded' }),
    inboxId: z.string().meta({ description: 'Inbox ID' }),
    previousWebhookUrl: z.string().optional().meta({ description: 'Previous webhook URL' }),
    newWebhookUrl: z.string().optional().meta({ description: 'New webhook URL' }),
    webhooksSubscribed: z.boolean().optional().meta({ description: 'Whether webhooks are subscribed' }),
    error: z.string().optional().meta({ description: 'Error message if failed' }),
}).strip().meta({ ref: 'UpdateFacebookWebhookUrlResult' });
export type UpdateFacebookWebhookUrlResult = z.infer<typeof UpdateFacebookWebhookUrlResultSchema>;

// =============================================================================
// PARAMETERS / QUERY
// =============================================================================

export const FacebookPageInfoParamsSchema = z.object({
    pageId: z.string().meta({ description: 'Facebook Page ID' }),
}).meta({ ref: 'FacebookPageInfoParams' });

export const GetFacebookInboxesQuerySchema = z.object({
    includeStats: z.boolean().optional(),
    checkHealth: z.boolean().optional(),
    businessEntityId: MongoDbIdParamSchema.optional().meta({ description: 'Filter by Business Entity ID' }),
}).meta({ ref: 'GetFacebookInboxesQuery' });

export const GetFacebookMessagesQuerySchema = z.object({
    limit: z.number().optional().default(50),
    before: z.string().optional(),
}).meta({ ref: 'GetFacebookMessagesQuery' });

export const FacebookInboxParamsSchema = z.object({
    inboxId: z.string().meta({ description: 'Inbox ID' }),
}).meta({ ref: 'FacebookInboxParams' });

export const FacebookConversationParamsSchema = z.object({
    inboxId: z.string().meta({ description: 'Inbox ID' }),
    conversationId: z.string().meta({ description: 'Conversation ID' }),
}).meta({ ref: 'FacebookConversationParams' });

// =============================================================================
// WEBHOOKS
// =============================================================================

// Webhook - Sender/Recipient
export const FacebookWebhookSenderSchema = z.object({
    id: z.string().meta({ description: 'Sender ID' }),
}).meta({ ref: 'FacebookWebhookSender' });
export type FacebookWebhookSender = z.infer<typeof FacebookWebhookSenderSchema>;

export const FacebookWebhookRecipientSchema = z.object({
    id: z.string().meta({ description: 'Recipient ID' }),
}).meta({ ref: 'FacebookWebhookRecipient' });
export type FacebookWebhookRecipient = z.infer<typeof FacebookWebhookRecipientSchema>;

// Webhook - Coordinates & Referral
export const FacebookWebhookCoordinatesSchema = z.object({
    lat: z.number().meta({ description: 'Latitude' }),
    long: z.number().meta({ description: 'Longitude' }),
}).meta({ ref: 'FacebookWebhookCoordinates' });
export type FacebookWebhookCoordinates = z.infer<typeof FacebookWebhookCoordinatesSchema>;

export const FacebookWebhookReferralSchema = z.object({
    ref: z.string().meta({ description: 'Referral reference' }),
    source: z.string().meta({ description: 'Referral source' }),
    type: z.string().meta({ description: 'Referral type' }),
}).meta({ ref: 'FacebookWebhookReferral' });
export type FacebookWebhookReferral = z.infer<typeof FacebookWebhookReferralSchema>;

// Webhook - Attachments
export const FacebookWebhookAttachmentPayloadSchema = z.object({
    url: z.string().optional().meta({ description: 'Attachment URL' }),
    coordinates: FacebookWebhookCoordinatesSchema.optional().meta({ description: 'Location coordinates' }),
    sticker_id: z.number().optional().meta({ description: 'Sticker ID' }),
}).meta({ ref: 'FacebookWebhookAttachmentPayload' });
export type FacebookWebhookAttachmentPayload = z.infer<typeof FacebookWebhookAttachmentPayloadSchema>;

export const FacebookWebhookAttachmentSchema = z.object({
    type: FacebookAttachmentTypeSchema.meta({ description: 'Attachment type' }),
    payload: FacebookWebhookAttachmentPayloadSchema.meta({ description: 'Attachment payload' }),
}).meta({ ref: 'FacebookWebhookAttachment' });
export type FacebookWebhookAttachment = z.infer<typeof FacebookWebhookAttachmentSchema>;

// Webhook - Quick Reply & Reply To
export const FacebookWebhookQuickReplySchema = z.object({
    payload: z.string().meta({ description: 'Quick reply payload' }),
}).meta({ ref: 'FacebookWebhookQuickReply' });
export type FacebookWebhookQuickReply = z.infer<typeof FacebookWebhookQuickReplySchema>;

export const FacebookWebhookReplyToSchema = z.object({
    mid: z.string().meta({ description: 'Message ID to reply to' }),
}).meta({ ref: 'FacebookWebhookReplyTo' });
export type FacebookWebhookReplyTo = z.infer<typeof FacebookWebhookReplyToSchema>;

// Webhook - Message
export const FacebookWebhookMessageSchema = z.object({
    mid: z.string().meta({ description: 'Message ID' }),
    text: z.string().optional().meta({ description: 'Message text' }),
    quick_reply: FacebookWebhookQuickReplySchema.optional().meta({ description: 'Quick reply data' }),
    attachments: z.array(FacebookWebhookAttachmentSchema).optional().meta({ description: 'Message attachments' }),
    reply_to: FacebookWebhookReplyToSchema.optional().meta({ description: 'Reply to message' }),
    is_echo: z.boolean().optional().meta({ description: 'Whether message is an echo' }),
    app_id: z.number().optional().meta({ description: 'App ID' }),
}).meta({ ref: 'FacebookWebhookMessage' });
export type FacebookWebhookMessage = z.infer<typeof FacebookWebhookMessageSchema>;

// Webhook - Read & Delivery
export const FacebookWebhookReadSchema = z.object({
    mids: z.array(z.string()).optional().meta({ description: 'Message IDs that were read' }),
    watermark: z.number().meta({ description: 'Read watermark' }),
}).meta({ ref: 'FacebookWebhookRead' });
export type FacebookWebhookRead = z.infer<typeof FacebookWebhookReadSchema>;

export const FacebookWebhookDeliverySchema = z.object({
    mids: z.array(z.string()).optional().meta({ description: 'Delivered message IDs' }),
    watermark: z.number().meta({ description: 'Delivery watermark' }),
}).meta({ ref: 'FacebookWebhookDelivery' });
export type FacebookWebhookDelivery = z.infer<typeof FacebookWebhookDeliverySchema>;

// Webhook - Opt-in
export const FacebookWebhookOptinSchema = z.object({
    ref: z.string().optional().meta({ description: 'Opt-in reference' }),
}).meta({ ref: 'FacebookWebhookOptin' });
export type FacebookWebhookOptin = z.infer<typeof FacebookWebhookOptinSchema>;

// Webhook - Messaging Event
export const FacebookWebhookMessagingSchema = z.object({
    sender: FacebookWebhookSenderSchema.meta({ description: 'Message sender' }),
    recipient: FacebookWebhookRecipientSchema.meta({ description: 'Message recipient' }),
    timestamp: z.number().meta({ description: 'Message timestamp' }),
    message: FacebookWebhookMessageSchema.optional().meta({ description: 'Message data' }),
    read: FacebookWebhookReadSchema.optional().meta({ description: 'Read data' }),
    delivery: FacebookWebhookDeliverySchema.optional().meta({ description: 'Delivery data' }),
    optin: FacebookWebhookOptinSchema.optional().meta({ description: 'Opt-in data' }),
    referral: FacebookWebhookReferralSchema.optional().meta({ description: 'Referral data' }),
}).meta({ ref: 'FacebookWebhookMessaging' });
export type FacebookWebhookMessaging = z.infer<typeof FacebookWebhookMessagingSchema>;

// Webhook - Entry & Body
export const FacebookWebhookEntrySchema = z.object({
    id: z.string().meta({ description: 'Entry ID' }),
    time: z.number().meta({ description: 'Entry timestamp' }),
    messaging: z.array(FacebookWebhookMessagingSchema).meta({ description: 'Messaging events' }),
}).meta({ ref: 'FacebookWebhookEntry' });
export type FacebookWebhookEntry = z.infer<typeof FacebookWebhookEntrySchema>;

export const FacebookWebhookBodySchema = z.object({
    object: z.string().meta({ description: 'Webhook object type' }),
    entry: z.array(FacebookWebhookEntrySchema).meta({ description: 'Webhook entries' }),
}).meta({ ref: 'FacebookWebhookBody' });
export type FacebookWebhookBody = z.infer<typeof FacebookWebhookBodySchema>;

// =============================================================================
// MESSAGING - SEND
// =============================================================================

export const SendFacebookMessageSchema = z.object({
    content: z.string().meta({ description: 'Message content' }),
    senderId: z.string().optional().meta({ description: 'Sender ID (agent)' }),
    attachmentUrl: z.string().optional(),
    attachmentType: FacebookAttachmentTypeSchema.optional(),
    replyToMessageId: z.string().optional(),
}).meta({ ref: 'SendFacebookMessage' });

export const SendFacebookAttachmentSchema = z.object({
    attachmentType: NativeInboxAttachmentTypeSchema,
    url: z.string(),
}).meta({ ref: 'SendFacebookAttachment' });

export const SendFacebookTestMessageSchema = z.object({
    recipientPsid: z.string().meta({ description: 'Test recipient PSID' }),
    messageText: z.string().meta({ description: 'Test message text' }),
}).meta({ ref: 'SendFacebookTestMessage' });

export const SendFacebookMessageResultSchema = z.object({
    success: z.boolean().meta({ description: 'Whether message was sent successfully' }),
    messageId: z.string().optional().meta({ description: 'Message ID from Facebook' }),
    errorMessage: z.string().optional().meta({ description: 'Error message if failed' }),
}).meta({ ref: 'SendFacebookMessageResult' });
export type SendMessageResult = z.infer<typeof SendFacebookMessageResultSchema>;

export const FacebookMessageResponseSchema = BaseOmnichannelMessageResponseSchema.extend({
    events: z.array(FacebookWebhookMessageSchema).optional().meta({ description: 'Raw Facebook messages data' }),
    messageId: z.string().optional().meta({ description: 'Facebook message ID' }),
    pageId: z.string().optional().meta({ description: 'Facebook page ID' }),
}).strip().meta({ ref: 'FacebookMessageResponse' });
export type FacebookMessageResponse = z.infer<typeof FacebookMessageResponseSchema>;
