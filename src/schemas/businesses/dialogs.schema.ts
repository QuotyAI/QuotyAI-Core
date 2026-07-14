import { z } from 'zod';
import { DialogQualitySchema, FactTagEnumSchema } from '../enums.schema.js';
import { MongoDbIdParamSchema, LlmConversationHistoryMessageSchema } from '../common.schema.js';

/**
 * Curated dialog example schema
 */
export const CuratedDialogSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Curated dialog ID' }),
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
    businessEntityId: MongoDbIdParamSchema.meta({ description: 'Business entity ID' }),
    chatwootConversationId: z.number().optional().meta({ description: 'Chatwoot conversation ID' }),
    chatwootMessageIds: z.array(z.number()).optional().meta({ description: 'Chatwoot message IDs' }),
    sourceBotId: MongoDbIdParamSchema.meta({ description: 'Source bot ID' }),
    content: z.string().meta({ description: 'Dialog content' }),
    userMessage: z.string().optional().meta({ description: 'User message' }),
    userMessageVectorEmbedding: z.array(z.number()).optional().meta({ description: 'User message vector embedding' }),
    alternativeUserMessage1: z.string().optional().meta({ description: 'Alternative user message 1' }),
    alternativeUserMessageVectorEmbedding1: z.array(z.number()).optional().meta({ description: 'Alternative user message 1 vector embedding' }),
    alternativeUserMessage2: z.string().optional().meta({ description: 'Alternative user message 2' }),
    alternativeUserMessageVectorEmbedding2: z.array(z.number()).optional().meta({ description: 'Alternative user message 2 vector embedding' }),
    alternativeUserMessage3: z.string().optional().meta({ description: 'Alternative user message 3' }),
    alternativeUserMessageVectorEmbedding3: z.array(z.number()).optional().meta({ description: 'Alternative user message 3 vector embedding' }),
    agentResponse: z.string().optional().meta({ description: 'Agent response' }),
    language: z.string().optional().meta({ description: 'Language' }),
    intent: z.string().optional().meta({ description: 'Intent' }),
    entities: z.string().optional().meta({ description: 'Entities as JSON string' }),
    tags: FactTagEnumSchema.array().optional().meta({ description: 'Tags' }),
    quality: DialogQualitySchema.meta({ description: 'Dialog quality' }),
    curatorNotes: z.string().optional().meta({ description: 'Curator notes' }),
    embeddingModelVersion: z.number().optional().meta({ description: 'Embedding model version' }),
    createdAt: z.date().meta({ description: 'Created at timestamp' }),
    deletedAt: z.date().optional().meta({ description: 'Deleted at timestamp' }),
}).strip().meta({ ref: 'CuratedDialog' });

/**
 * Create curated dialog request schema
 */
export const CreateCuratedDialogSchema = z.object({
    content: z.string().optional().meta({ description: 'Dialog content' }),
    businessEntityId: z.string().meta({ description: 'Business entity ID' }),
    sourceBotId: z.string().meta({ description: 'Source bot ID' }),
    chatwootConversationId: z.number().optional().meta({ description: 'Chatwoot conversation ID' }),
    chatwootMessageIds: z.array(z.number()).optional().meta({ description: 'Chatwoot message IDs' }),
    language: z.string().optional().meta({ description: 'Language' }),
    intent: z.string().optional().meta({ description: 'Intent' }),
    tags: FactTagEnumSchema.array().optional().meta({ description: 'Tags' }),
    quality: DialogQualitySchema.optional().meta({ description: 'Dialog quality' }),
    curatorNotes: z.string().optional().meta({ description: 'Curator notes' }),
    alternativeUserMessage1: z.string().optional().meta({ description: 'Alternative user message 1' }),
    alternativeUserMessage2: z.string().optional().meta({ description: 'Alternative user message 2' }),
    alternativeUserMessage3: z.string().optional().meta({ description: 'Alternative user message 3' }),
}).meta({ ref: 'CreateCuratedDialog' });

/**
 * Create manual curated dialog request schema
 */
export const CreateManualCuratedDialogSchema = z.object({
    content: z.string().optional().meta({ description: 'Dialog content' }),
    businessEntityId: z.string().meta({ description: 'Business entity ID' }),
    sourceBotId: z.string().meta({ description: 'Source bot ID' }),
    userMessage: z.string().meta({ description: 'User message' }),
    agentResponse: z.string().meta({ description: 'Agent response' }),
    chatwootConversationId: z.number().optional().meta({ description: 'Chatwoot conversation ID' }),
    chatwootMessageIds: z.array(z.number()).optional().meta({ description: 'Chatwoot message IDs' }),
    language: z.string().optional().meta({ description: 'Language' }),
    intent: z.string().optional().meta({ description: 'Intent' }),
    entities: z.string().optional().meta({ description: 'Entities as JSON string' }),
    tags: FactTagEnumSchema.array().meta({ description: 'Tags' }),
    quality: DialogQualitySchema.meta({ description: 'Dialog quality' }),
    curatorNotes: z.string().optional().meta({ description: 'Curator notes' }),
    alternativeUserMessage1: z.string().optional().meta({ description: 'Alternative user message 1' }),
    alternativeUserMessage2: z.string().optional().meta({ description: 'Alternative user message 2' }),
    alternativeUserMessage3: z.string().optional().meta({ description: 'Alternative user message 3' }),
}).meta({ ref: 'CreateManualCuratedDialog' });

/**
 * Get curated dialogs query parameters schema
 */
export const GetCuratedDialogsQuerySchema = z.object({
    language: z.string().optional().meta({ description: 'Filter by language' }),
    tags: z.string().optional().meta({ description: 'Filter by tags (comma-separated)' }),
    chatwootConversationId: z.number().optional().meta({ description: 'Filter by Chatwoot conversation ID' }),
    businessEntityId: z.string().optional().meta({ description: 'Filter by business entity ID' }),
    sourceBotId: z.string().optional().meta({ description: 'Filter by source bot ID' }),
    limit: z.number().optional().meta({ description: 'Maximum number of results' }),
    skip: z.number().optional().meta({ description: 'Number of results to skip' }),
    sortBy: z.string().optional().meta({ description: 'Sort field' }),
    sortOrder: z.string().optional().meta({ description: 'Sort order' }),
}).meta({ ref: 'GetCuratedDialogsQuery' });

/**
 * Curated dialog ID params schema
 */
export const CuratedDialogIdParamsSchema = z.object({
    id: z.string().meta({ description: 'Curated dialog ID' }),
}).meta({ ref: 'CuratedDialogIdParams' });

// ============================================================================
// PLAYGROUND TEST DIALOG SCHEMAS
// ============================================================================

/**
 * Playground test dialog schema
 */
export const PlaygroundDialogSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Playground dialog ID' }),
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
    businessEntityId: MongoDbIdParamSchema.meta({ description: 'Business entity ID' }),
    assistantId: MongoDbIdParamSchema.optional().meta({ description: 'Assistant ID' }),
    name: z.string().meta({ description: 'Dialog name' }),
    description: z.string().optional().meta({ description: 'Dialog description' }),
    messages: z.array(LlmConversationHistoryMessageSchema).meta({ description: 'Dialog messages' }),
    createdAt: z.date().optional().meta({ description: 'Created at timestamp' }),
    updatedAt: z.date().optional().meta({ description: 'Updated at timestamp' }),
}).strip().meta({ ref: 'PlaygroundDialog' });

/**
 * Create playground dialog request schema
 */
export const CreatePlaygroundDialogSchema = z.object({
    businessEntityId: z.string().meta({ description: 'Business entity ID' }),
    assistantId: z.string().optional().meta({ description: 'Assistant ID' }),
    name: z.string().meta({ description: 'Dialog name' }),
    description: z.string().optional().meta({ description: 'Dialog description' }),
    messages: z.array(LlmConversationHistoryMessageSchema).meta({ description: 'Dialog messages' }),
}).meta({ ref: 'CreatePlaygroundDialog' });

/**
 * Update playground dialog request schema
 */
export const UpdatePlaygroundDialogSchema = z.object({
    name: z.string().optional().meta({ description: 'Dialog name' }),
    description: z.string().optional().meta({ description: 'Dialog description' }),
    messages: z.array(LlmConversationHistoryMessageSchema).optional().meta({ description: 'Dialog messages' }),
}).meta({ ref: 'UpdatePlaygroundDialog' });

/**
 * Get playground dialogs query parameters schema
 */
export const GetPlaygroundDialogsQuerySchema = z.object({
    businessEntityId: z.string().optional().meta({ description: 'Filter by business entity ID' }),
    assistantId: z.string().optional().meta({ description: 'Filter by assistant ID' }),
    name: z.string().optional().meta({ description: 'Filter by name' }),
    limit: z.number().optional().meta({ description: 'Maximum number of results' }),
    skip: z.number().optional().meta({ description: 'Number of results to skip' }),
    sortBy: z.string().optional().meta({ description: 'Sort field' }),
    sortOrder: z.string().optional().meta({ description: 'Sort order' }),
}).meta({ ref: 'GetPlaygroundDialogsQuery' });

export type CuratedDialog = z.infer<typeof CuratedDialogSchema>;
export type CreateCuratedDialog = z.infer<typeof CreateCuratedDialogSchema>;
export type CreateManualCuratedDialog = z.infer<typeof CreateManualCuratedDialogSchema>;
export type GetCuratedDialogsQuery = z.infer<typeof GetCuratedDialogsQuerySchema>;
export type PlaygroundDialog = z.infer<typeof PlaygroundDialogSchema>;
export type CreatePlaygroundDialog = z.infer<typeof CreatePlaygroundDialogSchema>;
export type UpdatePlaygroundDialog = z.infer<typeof UpdatePlaygroundDialogSchema>;
export type GetPlaygroundDialogsQuery = z.infer<typeof GetPlaygroundDialogsQuerySchema>;