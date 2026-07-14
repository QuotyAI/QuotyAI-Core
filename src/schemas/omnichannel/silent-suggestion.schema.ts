import { z } from 'zod';
import { MongoDbIdParamSchema } from '../common.schema.js';

/**
 * Path parameters for silent suggestion endpoints
 */
export const SilentSuggestionParamsSchema = z.object({
  conversationId: MongoDbIdParamSchema.meta({
    description: 'Conversation ID (MongoDB ObjectId)',
    example: '507f1f77bcf86cd799439011',
  }),
}).meta({ ref: 'SilentSuggestionParams' });
export type SilentSuggestionParams = z.infer<typeof SilentSuggestionParamsSchema>;

/**
 * Response schema for silent AI suggestion generation
 * Returns the AI-generated suggestion without sending it to the customer
 */
export const SilentSuggestionResponseSchema = z.object({
  suggestion: z.string().meta({
    description: 'AI-generated suggestion text for the agent to send to the customer',
    example: 'Thank you for your interest! Our deluxe room is available at $150/night with breakfast included.',
  }),
  assistantId: z.string().meta({
    description: 'ID of the assistant that generated the suggestion',
    example: '507f1f77bcf86cd799439011',
  }),
  assistantName: z.string().meta({
    description: 'Name of the assistant that generated the suggestion',
    example: 'Sales Assistant',
  }),
  runId: z.string().meta({
    description: 'Run ID for correlating messages, langchain run and LLM observability',
    example: 'run_abc123def456',
  }),
}).meta({ ref: 'SilentSuggestionResponse' });
export type SilentSuggestionResponse = z.infer<typeof SilentSuggestionResponseSchema>;
