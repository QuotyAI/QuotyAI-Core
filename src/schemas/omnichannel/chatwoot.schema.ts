import { z } from 'zod';
import { AssistantRoleSchema, InboxBridgeTypeSchema, SortOrderSchema, ReviewedConversationSortFieldSchema, ReviewedConversationSortField, ConnectionStatusSchema } from '../enums.schema.js';
import { MongoDbIdParamSchema } from '../common.schema.js';


/**
 * Mark Conversation as Reviewed request schema
 */
export const MarkConversationReviewedSchema = z.object({
    businessEntityId: z.string().meta({ description: 'Business entity ID' }),
    accountId: z.string().meta({ description: 'Account ID' }),
    inboxId: z.number().meta({ description: 'Inbox ID' }),
    conversationId: z.number().meta({ description: 'Conversation ID' }),
    reviewerNotes: z.string().optional().meta({ description: 'Reviewer notes' }),
}).meta({ ref: 'MarkConversationReviewed' });

/**
 * Get Reviewed Conversations query params schema
 */
export const GetReviewedConversationsQuerySchema = z.object({
    accountId: z.string().optional().meta({ description: 'Account ID' }),
    inboxId: z.number().optional().meta({ description: 'Inbox ID' }),
    reviewerId: z.string().optional().meta({ description: 'Reviewer ID' }),
    limit: z.number().optional().default(50).meta({ description: 'Items per page' }),
    skip: z.number().optional().default(0).meta({ description: 'Number of results to skip' }),
    sortBy: ReviewedConversationSortFieldSchema.optional().default(ReviewedConversationSortField.REVIEWED_AT).meta({ description: 'Sort field' }),
    sortOrder: SortOrderSchema.optional().default('desc').meta({ description: 'Sort order' }),
}).meta({ ref: 'GetReviewedConversationsQuery' });

/**
 * Get Conversations query params schema
 */
export const GetConversationsQuerySchema = z.object({
    page: z.number().optional().default(1).meta({ description: 'Page number' }),
    limit: z.number().optional().default(20).meta({ description: 'Items per page' }),
}).meta({ ref: 'GetConversationsQuery' });

/**
 * Chatwoot Conversation schema (simplified)
 */
export const ChatwootConversationSchema = z.object({
    id: z.number().optional().meta({ description: 'Conversation ID' }),
    accountId: z.number().optional().meta({ description: 'Account ID' }),
    inboxId: z.number().optional().meta({ description: 'Inbox ID' }),
    status: z.string().optional().meta({ description: 'Conversation status' }),
    timestamp: z.number().optional().meta({ description: 'Timestamp' }),
    messages: z.array(z.any()).optional().meta({ description: 'Messages' }),
    // Additional fields from Chatwoot API
    meta: z.any().optional().meta({ description: 'Conversation metadata (sender info)' }),
    unread_count: z.number().optional().meta({ description: 'Unread message count' }),
    last_activity_at: z.number().optional().meta({ description: 'Last activity timestamp' }),
    last_non_activity_message: z.any().optional().meta({ description: 'Last non-activity message' }),
}).meta({ ref: 'ChatwootConversation' });

/**
 * Chatwoot Message schema
 */
export const ChatwootMessageSchema = z.object({
    id: z.number().optional().meta({ description: 'Message ID' }),
    content: z.string().optional().meta({ description: 'Message content' }),
    messageType: z.number().optional().meta({ description: 'Message type' }),
    sender: z.any().optional().meta({ description: 'Sender' }),
    createdAt: z.date().optional().meta({ description: 'Created at', format: 'date-time' }),
    // Additional fields from Chatwoot API
    created_at: z.number().optional().meta({ description: 'Created at (Unix timestamp)' }),
}).meta({ ref: 'ChatwootMessage' });

// Type exports
export type MarkConversationReviewed = z.infer<typeof MarkConversationReviewedSchema>;
export type GetReviewedConversationsQuery = z.infer<typeof GetReviewedConversationsQuerySchema>;
export type GetConversationsQuery = z.infer<typeof GetConversationsQuerySchema>;
export type ChatwootConversation = z.infer<typeof ChatwootConversationSchema>;
export type ChatwootMessage = z.infer<typeof ChatwootMessageSchema>;

// DTO Aliases for backward compatibility with services
export type CreateReviewedConversationDto = MarkConversationReviewed;
export type ReviewedConversationSearchDto = GetReviewedConversationsQuery;


/**
 * Union type for string or number ID
 */
export const StringOrNumberIdSchema = z.union([z.string(), z.number()]).meta({ ref: 'StringOrNumberId' });
export type StringOrNumberId = z.infer<typeof StringOrNumberIdSchema>;

/**
 * Connection Status enum
 */
export { ConnectionStatusSchema } from '../enums.schema.js';

/**
 * Create External Chatwoot Inbox Bridge request schema
 */
export const CreateExternalChatwootInboxBridgeSchema = z.object({
    parentExternalAccountId: z.string().meta({ description: 'External Chatwoot account ID' }),
    chatwootInboxId: z.number().optional().meta({ description: 'Chatwoot inbox ID' }),
    apiKeyId: z.string().meta({ description: 'API key ID for authentication' }),
    assistantRole: AssistantRoleSchema.optional().meta({ description: 'Assistant role' }),
    businessEntityId: z.string().optional().meta({ description: 'Business entity ID' }),
    environmentName: z.string().optional().meta({ description: 'Code-base environment name' }),
}).meta({ ref: 'CreateExternalChatwootInboxBridge' });

/**
 * Connect External Chatwoot Inbox Bridge request schema
 */
export const ConnectExternalChatwootInboxBridgeSchema = z.object({
    parentExternalAccountId: z.string().meta({ description: 'External Chatwoot account ID' }),
    chatwootInboxId: z.number().meta({ description: 'Chatwoot inbox ID' }),
    botAccessToken: z.string().meta({ description: 'Bot access token for Chatwoot' }),
    apiKeyId: z.string().meta({ description: 'API key ID for authentication' }),
    assistantRole: AssistantRoleSchema.optional().meta({ description: 'Assistant role' }),
    businessEntityId: MongoDbIdParamSchema.optional().meta({ description: 'Business entity ID' }),
    environmentName: z.string().optional().meta({ description: 'Code-base environment name' }),
}).meta({ ref: 'ConnectExternalChatwootInboxBridge' });

/**
 * External Chatwoot Inbox Bridge schema
 */
export const ExternalChatwootInboxBridgeSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Inbox Bridge ID', format: 'uuid' }),
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
    name: z.string().meta({ description: 'Inbox bridge name' }),
    isActive: z.boolean().default(true).meta({ description: 'Whether the inbox bridge is active' }),
    parentExternalAccountId: z.string().optional().meta({ description: 'Parent external account ID' }),
    chatwootHost: z.string().optional().meta({ description: 'Chatwoot host URL' }),
    chatwootUserAdminToken: z.string().optional().meta({ description: 'User admin API token for Chatwoot' }),
    chatwootAgentBotAccessToken: z.string().optional().meta({ description: 'Bot access token for Chatwoot' }),
    chatwootAgentBotId: z.number().optional().meta({ description: 'Chatwoot agent bot ID' }),
    chatwootAccountId: z.number().optional().meta({ description: 'Chatwoot account ID' }),
    createdChatwootInboxId: z.number().optional().meta({ description: 'Created Chatwoot inbox ID' }),
    latestConnectedChatwootInboxId: z.number().optional().meta({ description: 'Latest connected Chatwoot inbox ID' }),
    apiKeyId: z.string().meta({ description: 'API key ID for authentication' }),
    assistantRole: AssistantRoleSchema.optional().meta({ description: 'Assistant role' }),
    businessEntityId: z.string().optional().meta({ description: 'Business entity ID (when role=SALES)' }),
    environmentName: z.string().optional().meta({ description: 'Code-base environment name (when role=SALES)' }),
    managementUrl: z.string().optional().meta({ description: 'Management URL' }),
    messengerUrl: z.string().optional().meta({ description: 'Messenger URL' }),
    createdAt: z.date().meta({ description: 'Creation date', format: 'date-time' }),
    updatedAt: z.date().optional().meta({ description: 'Update date', format: 'date-time' }),
    deletedAt: z.date().optional().meta({ description: 'Deletion date', format: 'date-time' }),
}).strip().meta({ ref: 'ExternalChatwootInboxBridge' });

/**
 * Update External Chatwoot Inbox Bridge request schema
 */
export const UpdateExternalChatwootInboxBridgeSchema = z.object({
    name: z.string().optional().meta({ description: 'Name of the inbox bridge' }),
    isActive: z.boolean().optional().meta({ description: 'Whether the inbox bridge is active' }),
    chatwootHost: z.string().optional().meta({ description: 'Chatwoot host URL' }),
    userAdminToken: z.string().optional().meta({ description: 'User admin token for Chatwoot' }),
    botAccessToken: z.string().optional().meta({ description: 'Bot access token for Chatwoot' }),
    chatwootInboxId: z.number().optional().meta({ description: 'Chatwoot inbox ID' }),
    chatwootAccountId: z.number().optional().meta({ description: 'Chatwoot account ID' }),
    apiKeyId: z.string().optional().meta({ description: 'API key ID for authentication' }),
    assistantRole: AssistantRoleSchema.optional().meta({ description: 'Assistant role' }),
    businessEntityId: z.string().optional().meta({ description: 'Business entity ID (when role=SALES)' }),
    environmentName: z.string().optional().meta({ description: 'Code-base environment name (when role=SALES)' }),
    managementUrl: z.string().optional().meta({ description: 'Management URL' }),
    messengerUrl: z.string().optional().meta({ description: 'Messenger URL' }),
}).meta({ ref: 'UpdateExternalChatwootInboxBridge' });

/**
 * Create External Chatwoot Account request schema
 */
export const CreateExternalChatwootAccountSchema = z.object({
    name: z.string().meta({ description: 'Name of the external Chatwoot account' }),
    host: z.string().meta({ description: 'Chatwoot host URL' }),
    accountId: z.number().meta({ description: 'Chatwoot account ID' }),
    userAdminAccessToken: z.string().meta({ description: 'User admin access token for Chatwoot' }),
}).meta({ ref: 'CreateExternalChatwootAccount' });

/**
 * External Chatwoot Account schema
 */
export const ExternalChatwootAccountSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Account ID', format: 'uuid' }),
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
    name: z.string().meta({ description: 'Account name' }),
    host: z.string().meta({ description: 'Chatwoot host URL' }),
    accountId: z.number().meta({ description: 'Chatwoot account ID' }),
    createdAt: z.date().meta({ description: 'Creation date', format: 'date-time' }),
    updatedAt: z.date().optional().meta({ description: 'Update date', format: 'date-time' }),
}).strip().meta({ ref: 'ExternalChatwootAccount' });

/**
 * Update External Chatwoot Account request schema
 */
export const UpdateExternalChatwootAccountSchema = z.object({
    name: z.string().optional().meta({ description: 'Name of the external Chatwoot account' }),
    host: z.string().optional().meta({ description: 'Chatwoot host URL' }),
    accountId: z.number().optional().meta({ description: 'Chatwoot account ID' }),
    userAdminAccessToken: z.string().optional().meta({ description: 'User admin access token for Chatwoot' }),
}).meta({ ref: 'UpdateExternalChatwootAccount' });

/**
 * Chatwoot Inbox schema
 */
export const ChatwootInboxSchema = z.object({
    id: z.number().optional().meta({ description: 'Chatwoot inbox ID' }),
    name: z.string().optional().meta({ description: 'Inbox name' }),
    channel_type: z.string().optional().meta({ description: 'Channel type' }),
    enable_auto_assignment: z.boolean().optional().meta({ description: 'Enable auto assignment' }),
}).meta({ ref: 'ChatwootInbox' });

/**
 * Chatwoot AgentBot schema - based on Chatwoot API AgentBot type
 */
export const ChatwootAgentBotSchema = z.object({
    id: z.number().optional().meta({ description: 'ID of the agent bot' }),
    name: z.string().optional().meta({ description: 'The name of the agent bot' }),
    description: z.string().optional().meta({ description: 'The description about the agent bot' }),
    thumbnail: z.string().optional().meta({ description: 'The thumbnail of the agent bot' }),
    outgoing_url: z.string().url().optional().meta({ description: 'The webhook URL for the bot' }),
    bot_type: z.string().optional().meta({ description: 'The type of the bot' }),
    bot_config: z.record(z.string(), z.unknown()).optional().meta({ description: 'The configuration of the bot' }),
    account_id: z.number().optional().meta({ description: 'Account ID if it\'s an account specific bot' }),
    access_token: z.string().optional().meta({ description: 'The access token for the bot' }),
    system_bot: z.boolean().optional().meta({ description: 'Whether the bot is a system bot' }),
}).meta({ ref: 'ChatwootAgentBot' });

/**
 * Inbox Agent Bot Info schema
 */
export const InboxAgentBotInfoSchema = z.object({
    inbox: ChatwootInboxSchema,
    agentBot: ChatwootAgentBotSchema.optional().meta({ description: 'Agent bot' }),
    inboxBridge: ExternalChatwootInboxBridgeSchema.optional().meta({ description: 'Inbox bridge' }),
}).meta({ ref: 'InboxAgentBotInfo' });

/**
 * Reassign Chatwoot Inbox Bridge request schema
 */
export const ReassignChatwootInboxBridgeSchema = z.object({
    assistantRole: AssistantRoleSchema.meta({ description: 'Assistant role' }),
    businessEntityId: z.string().meta({ description: 'Business entity ID to reassign the bot to' }),
    environmentName: z.string().meta({ description: 'Code-base environment name' }),
}).meta({ ref: 'ReassignChatwootInboxBridge' });

/**
 * Reconnect External Inbox Bridge request schema
 */
export const ReconnectExternalInboxBridgeSchema = z.object({
    accountId: z.string().meta({ description: 'External Chatwoot account ID' }),
    inboxId: z.number().meta({ description: 'Chatwoot inbox ID to reconnect' }),
}).meta({ ref: 'ReconnectExternalInboxBridge' });

/**
 * Generated ID response schema
 */
export const GeneratedIdSchema = z.object({
    generatedId: z.string().meta({ description: 'Generated UUID' }),
}).meta({ ref: 'GeneratedId' });

/**
 * Base Inbox Bridge schema
 */
export const BaseInboxBridgeSchema = z.object({
    _id: z.string().meta({ description: 'Inbox Bridge ID' }),
    name: z.string().meta({ description: 'Inbox bridge name' }),
    type: InboxBridgeTypeSchema.meta({ description: 'Inbox bridge type' }),
    isActive: z.boolean().optional().meta({ description: 'Whether the inbox bridge is active' }),
    apiKeyId: z.string().optional().meta({ description: 'API key ID' }),
    createdAt: z.date().meta({ description: 'Creation date', format: 'date-time' }),
    updatedAt: z.date().optional().meta({ description: 'Update date', format: 'date-time' }),
    managementUrl: z.string().optional().meta({ description: 'Management URL' }),
    messengerUrl: z.string().optional().meta({ description: 'Messenger URL' }),
}).strip().meta({ ref: 'BaseInboxBridge' });

// Type exports
export type ConnectionStatus = z.infer<typeof ConnectionStatusSchema>;
export type InboxBridgeType = z.infer<typeof InboxBridgeTypeSchema>;
export type CreateExternalChatwootInboxBridge = z.infer<typeof CreateExternalChatwootInboxBridgeSchema>;
export type ConnectExternalChatwootInboxBridge = z.infer<typeof ConnectExternalChatwootInboxBridgeSchema>;
export type ExternalChatwootInboxBridge = z.infer<typeof ExternalChatwootInboxBridgeSchema>;
export type UpdateExternalChatwootInboxBridge = z.infer<typeof UpdateExternalChatwootInboxBridgeSchema>;
export type CreateExternalChatwootAccount = z.infer<typeof CreateExternalChatwootAccountSchema>;
export type ExternalChatwootAccount = z.infer<typeof ExternalChatwootAccountSchema>;
export type UpdateExternalChatwootAccount = z.infer<typeof UpdateExternalChatwootAccountSchema>;
export type ChatwootInbox = z.infer<typeof ChatwootInboxSchema>;
export type ChatwootAgentBot = z.infer<typeof ChatwootAgentBotSchema>;
export type ReassignChatwootInboxBridge = z.infer<typeof ReassignChatwootInboxBridgeSchema>;
export type ReconnectExternalInboxBridge = z.infer<typeof ReconnectExternalInboxBridgeSchema>;
export type BaseInboxBridge = z.infer<typeof BaseInboxBridgeSchema>;
export type InboxAgentBotInfo = z.infer<typeof InboxAgentBotInfoSchema>;
export type GeneratedId = z.infer<typeof GeneratedIdSchema>;
