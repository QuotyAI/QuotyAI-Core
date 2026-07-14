import { z } from 'zod';
import { LLMAgentIdSchema, LLMOverrideLevelSchema, LLMProcessTypeSchema, LLMProviderSchema, LlmSelectionStrategySchema } from '../enums.schema.js';
import { MongoDbIdParamSchema } from '../common.schema.js';

/**
 * Path param schemas for LLM Config routes
 */
export const LlmConfigCredentialIdParamSchema = z.object({
  credentialId: MongoDbIdParamSchema.meta({ description: 'Provider credential ID' }),
}).meta({ ref: 'LlmConfigCredentialIdParam' });

export const LlmConfigModelConfigIdParamSchema = z.object({
  configId: MongoDbIdParamSchema.meta({ description: 'Model config ID' }),
}).meta({ ref: 'LlmConfigModelConfigIdParam' });

export const LlmConfigOverrideIdParamSchema = z.object({
  overrideId: MongoDbIdParamSchema.meta({ description: 'Config override ID' }),
}).meta({ ref: 'LlmConfigOverrideIdParam' });

/**
 * LLM Model Config schema (BYOK + model selection)
 */
export const LlmModelConfigSchema = z.object({
  _id: MongoDbIdParamSchema.meta({ description: 'LLM Model Config ID' }),
  tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
  name: z.string().meta({ description: 'Name of the model config' }),
  llmProviderCredentialId: MongoDbIdParamSchema.meta({ description: 'Reference to provider credential' }),
  model: z.string().meta({ description: 'Model name (e.g., gpt-4, claude-3-opus)' }),
  temperature: z.number().optional().meta({ description: 'Temperature for generation' }),
  maxTokens: z.number().optional().meta({ description: 'Max tokens for response' }),
  additionalModelConfig: z.record(z.string(), z.unknown()).optional().meta({ description: 'Additional model-specific config' }),
  isActive: z.boolean().default(true).meta({ description: 'Whether this config is active' }),
  createdAt: z.date().optional().meta({ description: 'Creation date' }),
  updatedAt: z.date().optional().meta({ description: 'Update date' }),
  deletedAt: z.date().optional().meta({ description: 'Deletion date' }),
}).strip().meta({ ref: 'LlmModelConfig' });

/**
 * Create LLM Model Config request schema
 */
export const CreateLlmModelConfigSchema = z.object({
  name: z.string().meta({ description: 'Name of the model config' }),
  llmProviderCredentialId: z.string().meta({ description: 'Provider credential ID' }),
  model: z.string().meta({ description: 'Model name' }),
  temperature: z.number().optional().meta({ description: 'Temperature' }),
  maxTokens: z.number().optional().meta({ description: 'Max tokens' }),
  additionalModelConfig: z.record(z.string(), z.unknown()).optional().meta({ description: 'Additional config' }),
}).meta({ ref: 'CreateLlmModelConfig' });

/**
 * Update LLM Model Config request schema
 */
export const UpdateLlmModelConfigSchema = z.object({
  name: z.string().optional().meta({ description: 'Name of the model config' }),
  llmProviderCredentialId: z.string().optional().meta({ description: 'Provider credential ID' }),
  model: z.string().optional().meta({ description: 'Model name' }),
  temperature: z.number().optional().meta({ description: 'Temperature' }),
  maxTokens: z.number().optional().meta({ description: 'Max tokens' }),
  additionalModelConfig: z.record(z.string(), z.unknown()).optional().meta({ description: 'Additional config' }),
  isActive: z.boolean().optional().meta({ description: 'Whether active' }),
}).meta({ ref: 'UpdateLlmModelConfig' });

// Type exports
export type LlmModelConfig = z.infer<typeof LlmModelConfigSchema>;
export type CreateLlmModelConfig = z.infer<typeof CreateLlmModelConfigSchema>;
export type UpdateLlmModelConfig = z.infer<typeof UpdateLlmModelConfigSchema>;
/**
 * LLM Config Override schema (decision matrix)
 */

export const LlmConfigOverrideSchema = z.object({
  _id: MongoDbIdParamSchema.meta({ description: 'LLM Config Override ID' }),
  tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
  processType: LLMProcessTypeSchema.meta({ description: 'Process type' }),
  agentId: LLMAgentIdSchema.optional().meta({ description: 'Specific agent ID (optional)' }),
  assistantId: MongoDbIdParamSchema.optional().meta({ description: 'Assistant ID (optional)' }),
  level: LLMOverrideLevelSchema.meta({ description: 'Context level' }),

  // Context-specific IDs (replaces referenceId)
  conversationId: z.string().optional().meta({ description: 'Conversation ID (for CONVERSATION level)' }),
  inboxId: z.string().optional().meta({ description: 'Inbox ID (for INBOX level)' }),
  businessEntityId: MongoDbIdParamSchema.optional().meta({ description: 'Business Entity ID (for BUSINESS_ENTITY level)' }),

  // Model config references (ordered list + selection strategy)
  llmModelConfigIds: z.array(MongoDbIdParamSchema).meta({ description: 'Ordered list of model config IDs' }),
  selectionStrategy: LlmSelectionStrategySchema.meta({ description: 'Selection strategy: priority or loop' }),
  createdAt: z.date().optional().meta({ description: 'Creation date' }),
  updatedAt: z.date().optional().meta({ description: 'Update date' }),
}).strip().meta({ ref: 'LlmConfigOverride' });/**
 * Create LLM Config Override request schema
 */

export const CreateLlmConfigOverrideSchema = z.object({
  processType: LLMProcessTypeSchema.meta({ description: 'Process type' }),
  agentId: LLMAgentIdSchema.optional().meta({ description: 'Specific agent ID' }),
  level: LLMOverrideLevelSchema.meta({ description: 'Context level' }),

  // Context-specific IDs
  conversationId: z.string().optional().meta({ description: 'Conversation ID (for CONVERSATION level)' }),
  assistantId: MongoDbIdParamSchema.optional().meta({ description: 'Assistant ID' }),
  inboxId: z.string().optional().meta({ description: 'Inbox ID (for INBOX level)' }),
  businessEntityId: MongoDbIdParamSchema.optional().meta({ description: 'Business Entity ID (for BUSINESS_ENTITY level)' }),

  llmModelConfigIds: z.array(z.string()).min(1).meta({ description: 'Ordered list of model config IDs (at least 1)' }),
  selectionStrategy: LlmSelectionStrategySchema.meta({ description: 'Selection strategy: priority or loop' }),
}).meta({ ref: 'CreateLlmConfigOverride' });
/**
 * Update LLM Config Override request schema
 */

export const UpdateLlmConfigOverrideSchema = z.object({
  processType: LLMProcessTypeSchema.optional().meta({ description: 'Process type' }),
  agentId: LLMAgentIdSchema.optional().meta({ description: 'Specific agent ID' }),
  level: LLMOverrideLevelSchema.optional().meta({ description: 'Context level' }),

  // Context-specific IDs
  assistantId: MongoDbIdParamSchema.optional().meta({ description: 'Assistant ID' }),
  conversationId: z.string().optional().meta({ description: 'Conversation ID (for CONVERSATION level)' }),
  inboxId: z.string().optional().meta({ description: 'Inbox ID (for INBOX level)' }),
  businessEntityId: MongoDbIdParamSchema.optional().meta({ description: 'Business Entity ID (for BUSINESS_ENTITY level)' }),

  llmModelConfigIds: z.array(z.string()).optional().meta({ description: 'Ordered list of model config IDs' }),
  selectionStrategy: LlmSelectionStrategySchema.optional().meta({ description: 'Selection strategy: priority or loop' }),
}).meta({ ref: 'UpdateLlmConfigOverride' });
/**
 * Resolve LLM Config request schema
 */

export const ResolveLlmConfigSchema = z.object({
  processType: LLMProcessTypeSchema.meta({ description: 'Process type' }),
  agentId: LLMAgentIdSchema.optional().meta({ description: 'Agent ID' }),

  assistantId: MongoDbIdParamSchema.optional().meta({ description: 'Assistant ID' }),
  conversationId: z.string().optional().meta({ description: 'Conversation ID' }),
  inboxId: z.string().optional().meta({ description: 'Inbox ID' }),
  businessEntityId: MongoDbIdParamSchema.optional().meta({ description: 'Business Entity ID' }),
}).meta({ ref: 'ResolveLlmConfig' });
// Type exports

export type LlmConfigOverride = z.infer<typeof LlmConfigOverrideSchema>;
export type CreateLlmConfigOverride = z.infer<typeof CreateLlmConfigOverrideSchema>;
export type UpdateLlmConfigOverride = z.infer<typeof UpdateLlmConfigOverrideSchema>;
export type ResolveLlmConfig = z.infer<typeof ResolveLlmConfigSchema>;
/**
 * LLM Provider Credential schema (BYOK - provider credentials only)
 */

export const LlmProviderCredentialSchema = z.object({
  _id: MongoDbIdParamSchema.meta({ description: 'LLM Provider Credential ID' }),
  tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
  name: z.string().meta({ description: 'Name of the provider credential' }),
  provider: LLMProviderSchema,
  apiKeyMasked: z.string().meta({ description: 'Masked API key (first 4 chars + ****)' }),
  baseUrl: z.string().optional().meta({ description: 'Base URL for custom endpoints' }),
  additionalConfig: z.record(z.string(), z.unknown()).optional().meta({ description: 'Additional configuration' }),
  createdAt: z.date().optional().meta({ description: 'Creation date' }),
  updatedAt: z.date().optional().meta({ description: 'Update date' }),
  deletedAt: z.date().optional().meta({ description: 'Deletion date' }),
}).strip().meta({ ref: 'LlmProviderCredential' });
/**
 * Create LLM Provider Credential request schema
 */

export const CreateLlmProviderCredentialSchema = z.object({
  name: z.string().meta({ description: 'Name of the provider credential' }),
  provider: LLMProviderSchema,
  apiKey: z.string().meta({ description: 'API key' }),
  baseUrl: z.string().optional().meta({ description: 'Base URL for custom endpoints' }),
  additionalConfig: z.record(z.string(), z.unknown()).optional().meta({ description: 'Additional configuration' }),
}).meta({ ref: 'CreateLlmProviderCredential' });
/**
 * Update LLM Provider Credential request schema
 */

export const UpdateLlmProviderCredentialSchema = z.object({
  name: z.string().optional().meta({ description: 'Name of the provider credential' }),
  provider: LLMProviderSchema.optional(),
  apiKey: z.string().optional().meta({ description: 'API key' }),
  baseUrl: z.string().optional().meta({ description: 'Base URL for custom endpoints' }),
  additionalConfig: z.record(z.string(), z.unknown()).optional().meta({ description: 'Additional configuration' }),
}).meta({ ref: 'UpdateLlmProviderCredential' });
// Type exports

export type LlmProviderCredential = z.infer<typeof LlmProviderCredentialSchema>;
export type CreateLlmProviderCredential = z.infer<typeof CreateLlmProviderCredentialSchema>;
export type UpdateLlmProviderCredential = z.infer<typeof UpdateLlmProviderCredentialSchema>;

/**
 * Test Model Config response schema
 */
export const TestModelConfigResponseSchema = z.object({
  success: z.boolean().meta({ description: 'Whether the test succeeded' }),
  message: z.string().meta({ description: 'Result message' }),
  response: z.string().optional().meta({ description: 'LLM response content' }),
  model: z.string().optional().meta({ description: 'Model that was tested' }),
  provider: z.string().optional().meta({ description: 'Provider used' }),
  durationMs: z.number().optional().meta({ description: 'Test duration in milliseconds' }),
  tokenUsage: z.object({
    prompt: z.number().meta({ description: 'Prompt tokens' }),
    completion: z.number().meta({ description: 'Completion tokens' }),
    total: z.number().meta({ description: 'Total tokens' }),
  }).optional().meta({ description: 'Token usage information' }),
}).meta({ ref: 'TestModelConfigResponse' });

export type TestModelConfigResponse = z.infer<typeof TestModelConfigResponseSchema>;

