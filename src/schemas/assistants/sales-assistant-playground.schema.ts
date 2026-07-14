import { z } from 'zod';
import { ResponseFormatSchema } from '../enums.schema.js';
import { LlmConversationHistoryMessageSchema, MongoDbIdParamSchema } from '../common.schema.js';
import { SalesAssistantConversationStateSchema } from './sales-assistants.schema.js';

export const ProcessSalesAssistantPlaygroundMessageRequestSchema = z.object({
    message: z.string().meta({ description: 'Message to process' }),
    customerId: z.string().optional().meta({ description: 'Customer identifier' }),
    customerName: z.string().optional().meta({ description: 'Customer name' }),
    conversationState: SalesAssistantConversationStateSchema.optional().meta({ description: 'Conversation state' }),
    conversationHistory: z.array(LlmConversationHistoryMessageSchema).optional().meta({ description: 'Conversation history for context' }),
    responseFormat: ResponseFormatSchema.optional().meta({ description: 'Response format' }),
    metadata: z.record(z.string(), z.unknown()).optional().meta({ description: 'Additional metadata' })
}).meta({ ref: 'ProcessSalesAssistantMessageRequest' });

export const GenerateDemoConversationRequestSchema = z.object({
    assistantId: MongoDbIdParamSchema.meta({ description: 'Sales Assistant ID' }),
    businessEntityId: MongoDbIdParamSchema.meta({ description: 'Business Entity ID' }),
    scenario: z.string().optional().meta({ description: 'Scenario description' }),
}).meta({ ref: 'GenerateDemoConversationRequest' });

export const GenerateDemoConversationResponseSchema = z.object({
    conversationHistory: z.array(LlmConversationHistoryMessageSchema).meta({ description: 'Conversation history' }),
    nextUserMessage: z.string().optional().meta({ description: 'Suggested next user message' }),
}).meta({ ref: 'GenerateDemoConversationResponse' });


export const DebugPipelineRequestSchema = z.object({
    message: z.string().meta({ description: 'Customer message to test' }),
}).meta({ ref: 'DebugPipelineRequest' });

export const DebugPipelineResponseSchema = z.object({
    aiResponse: z.string().nullable(),
    aiError: z.string().optional(),
    durationMs: z.number(),
}).meta({ ref: 'DebugPipelineResponse' });

export type ProcessSalesAssistantMessageRequest = z.infer<typeof ProcessSalesAssistantPlaygroundMessageRequestSchema>;
export type GenerateDemoConversationRequest = z.infer<typeof GenerateDemoConversationRequestSchema>;
export type GenerateDemoConversationResponse = z.infer<typeof GenerateDemoConversationResponseSchema>;
export type DebugPipelineRequest = z.infer<typeof DebugPipelineRequestSchema>;
export type DebugPipelineResponse = z.infer<typeof DebugPipelineResponseSchema>;
