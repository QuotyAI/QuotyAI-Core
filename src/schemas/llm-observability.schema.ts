/** LLM observability Zod schemas */

import { z } from 'zod';
import { LLMAgentIdSchema, LLMProviderSchema, LlmSelectionStrategySchema, UnifiedInboxChannelTypeSchema, LlmObservabilitySourceSchema } from './enums.schema.js';
import { MongoDbIdParamSchema, UnifiedConversationIdSchema } from './common.schema.js';

// ── Core data schemas ──────────────────────────────

/** LangChain run event */
export const LangChainRunEventSchema = z.object({
    name: z.string().meta({
        description: 'Event name',
    }),
    time: z.string().meta({
        description: 'Event time',
    }),
    kwargs: z.record(z.string(), z.unknown()).optional().meta({
        description: 'Event keyword arguments',
    }),
}).meta({ ref: 'LangChainRunEvent' });
export type LangChainRunEvent = z.infer<typeof LangChainRunEventSchema>;

/** LangChain usage metadata */
export const LangChainUsageMetadataSchema = z.object({
    input_tokens: z.number().meta({
        description: 'Number of input tokens',
    }),
    output_tokens: z.number().meta({
        description: 'Number of output tokens',
    }),
    total_tokens: z.number().meta({
        description: 'Total tokens used',
    }),
}).meta({ ref: 'LangChainUsageMetadata' });
export type LangChainUsageMetadata = z.infer<typeof LangChainUsageMetadataSchema>;

/** Tool call within a LangChain AI message */
export const LangChainToolCallSchema = z.object({
    id: z.string().meta({
        description: 'Unique identifier for the tool call',
    }),
    name: z.string().meta({
        description: 'Name of the tool being called',
    }),
    args: z.record(z.string(), z.unknown()).meta({
        description: 'Arguments passed to the tool',
    }),
    type: z.string().optional().meta({
        description: 'Type of tool call',
    }),
}).meta({ ref: 'LangChainToolCall' });
export type LangChainToolCall = z.infer<typeof LangChainToolCallSchema>;

/** LangChain message (Human, AI, System, Tool) */
export const LangChainMessageSchema = z.object({
    lc_serializable: z.boolean().optional().meta({
        description: 'Whether the message is serializable',
    }),
    lc_kwargs: z.record(z.string(), z.unknown()).optional().meta({
        description: 'Serialization keyword arguments',
    }),
    lc_namespace: z.array(z.string()).optional().meta({
        description: 'LangChain namespace for the message type',
    }),
    id: z.string().optional().meta({
        description: 'Message ID',
    }),
    name: z.string().optional().meta({
        description: 'Message name',
    }),
    kwargs: z.record(z.string(), z.unknown()).optional().meta({
        description: 'Message kwargs (may contain content/contentBlocks)',
    }),
    content: z.union([z.string(), z.array(z.unknown())]).optional().meta({
        description: 'Message content (string or content blocks)',
    }),
    additional_kwargs: z.record(z.string(), z.unknown()).optional().meta({
        description: 'Additional keyword arguments',
    }),
    response_metadata: z.record(z.string(), z.unknown()).optional().meta({
        description: 'Response metadata',
    }),
    type: z.string().optional().meta({
        description: 'Message type (human, ai, system, tool)',
    }),
    tool_calls: z.array(LangChainToolCallSchema).optional().meta({
        description: 'Tool calls within an AI message',
    }),
    invalid_tool_calls: z.array(z.unknown()).optional().meta({
        description: 'Invalid tool calls',
    }),
    usage_metadata: LangChainUsageMetadataSchema.optional().meta({
        description: 'Token usage metadata for the message',
    }),
}).meta({ ref: 'LangChainMessage' });
export type LangChainMessage = z.infer<typeof LangChainMessageSchema>;

/** Error information for a run */
export const LangChainRunErrorSchema = z.object({
    message: z.string().meta({
        description: 'Error message',
    }),
    stack: z.string().optional().meta({
        description: 'Error stack trace',
    }),
    code: z.string().optional().meta({
        description: 'Error code',
    }),
}).meta({ ref: 'LangChainRunError' });
export type LangChainRunError = z.infer<typeof LangChainRunErrorSchema>;

/**
 * LangChain run schema.
 *
 * NOTE: child_runs is defined as optional array of unknown to avoid
 * z.lazy(), which causes hono-openapi / zod-to-json-schema to wrap
 * ALL references to LangChainRun in unresolved __schema0 $defs.
 * The LangChainRun TypeScript interface retains the correct recursive
 * type (LangChainRun[]) for compile-time type safety.
 */
export const LangChainRunSchema = z.object({
    id: z.string().meta({
        description: 'Unique identifier for this run',
    }),
    name: z.string().meta({
        description: 'Name of the run',
    }),
    parent_run_id: z.string().optional().meta({
        description: 'Parent run ID',
    }),
    start_time: z.number().meta({
        description: 'Start time in milliseconds since epoch',
    }),
    end_time: z.number().optional().meta({
        description: 'End time in milliseconds since epoch',
    }),
    _serialized_start_time: z.string().optional().meta({
        description: 'Serialized start time in ISO format',
    }),
    serialized: z.record(z.string(), z.unknown()).optional().meta({
        description: 'Serialized representation of the runnable',
    }),
    events: z.array(LangChainRunEventSchema).optional().meta({
        description: 'Events that occurred during the run',
    }),
    inputs: z.object({
        messages: z.array(LangChainMessageSchema).optional().meta({
            description: 'Input messages',
        }),
    }).catchall(z.unknown()).optional().meta({
        description: 'Input data for the run',
    }),
    outputs: z.object({
        messages: z.array(LangChainMessageSchema).optional().meta({
            description: 'Output messages',
        }),
        generations: z.array(z.array(z.object({
            text: z.string().optional().meta({
                description: 'Generated text',
            }),
            message: LangChainMessageSchema.optional().meta({
                description: 'Generated message',
            }),
            generationInfo: z.record(z.string(), z.unknown()).optional().meta({
                description: 'Generation info',
            }),
        }))).optional().meta({
            description: 'LLM generations',
        }),
        llmOutput: z.object({
            tokenUsage: z.object({
                promptTokens: z.number().optional().meta({
                    description: 'Prompt tokens',
                }),
                completionTokens: z.number().optional().meta({
                    description: 'Completion tokens',
                }),
                totalTokens: z.number().optional().meta({
                    description: 'Total tokens',
                }),
            }).optional().meta({
                description: 'Token usage',
            }),
        }).optional().meta({
            description: 'LLM output metadata',
        }),
        output: z.unknown().optional().meta({
            description: 'Generic output value',
        }),
    }).catchall(z.unknown()).optional().meta({
        description: 'Output data from the run',
    }),
    usage_metadata: LangChainUsageMetadataSchema.optional().meta({
        description: 'Token usage metadata for the run',
    }),
    execution_order: z.number().meta({
        description: 'Execution order within the parent run',
    }),
    child_execution_order: z.number().meta({
        description: 'Child execution order',
    }),
    run_type: z.string().meta({
        description: 'Run type (llm, tool, chain, retriever, etc.)',
    }),
    child_runs: z.array(z.unknown()).optional().meta({
        description: 'Nested child runs',
    }),
    extra: z.record(z.string(), z.unknown()).optional().meta({
        description: 'Additional metadata/extra data',
    }),
    tags: z.array(z.string()).optional().meta({
        description: 'Tags associated with the run',
    }),
    trace_id: z.string().optional().meta({
        description: 'Trace ID for distributed tracing',
    }),
    dotted_order: z.string().optional().meta({
        description: 'Dotted order for hierarchical ordering',
    }),
    reference_example_id: z.string().optional().meta({
        description: 'Reference example ID',
    }),
}).strip().meta({ ref: 'LangChainRun' });
export type LangChainRun = z.infer<typeof LangChainRunSchema>;

// ── App-level schemas ──────────────────────────────

/** LLM configuration observability schema */
export const LLMConfigSchema = z.object({
    provider: LLMProviderSchema.optional().meta({
        description: 'LLM provider (openai, anthropic, etc.)',
    }),
    model: z.string().optional().meta({
        description: 'Model name/identifier',
    }),
    baseUrl: z.string().optional().meta({
        description: 'Base URL for the LLM API',
    }),
    selectionStrategy: LlmSelectionStrategySchema.optional().meta({
        description: 'Selection strategy: priority or loop',
    }),
    modelConfigCount: z.number().optional().meta({
        description: 'Number of model configs in the override',
    }),
    llmModelConfigId: MongoDbIdParamSchema.optional().meta({
        description: 'LLM model config ID used for this run',
    }),
    llmOverrideId: MongoDbIdParamSchema.optional().meta({
        description: 'LLM config override ID used for resolution',
    }),
}).meta({ ref: 'LLMConfig' });
export type LLMConfig = z.infer<typeof LLMConfigSchema>;

/** LLM run response schema */
export const LLMRunResponseSchema = z.object({
    _id: MongoDbIdParamSchema.meta({
        description: 'Run ID',
    }),
    runName: z.string().optional().meta({
        description: 'Human-readable run name for observability display',
    }),
    tenantId: MongoDbIdParamSchema.meta({
        description: 'Tenant identifier',
    }),
    businessEntityId: MongoDbIdParamSchema.meta({
        description: 'Business entity identifier',
    }),
    assistantBuildId: MongoDbIdParamSchema.optional().meta({
        description: 'Build identifier for the assistant configuration',
    }),
    llmAgentId: LLMAgentIdSchema.meta({
        description: 'LLM agent identifier',
    }),
    llmAgentDescription: z.string().optional().meta({
        description: 'Description of the LLM agent',
    }),
    assistantPipelineRunId: MongoDbIdParamSchema.optional().meta({
        description: 'Reference to the assistant pipeline run',
    }),
    conversationId: UnifiedConversationIdSchema.meta({
        description: 'Conversation identifier',
    }),
    messageId: z.string().optional().meta({
        description: 'Message identifier',
    }),
    channelType: UnifiedInboxChannelTypeSchema.meta({
        description: 'Channel type (telegram, facebook, etc.)',
    }),
    llmConfig: LLMConfigSchema.meta({
        description: 'LLM configuration snapshot',
    }),
    metadata: z.object({
        timestamp: z.date().meta({
            description: 'When the record was created',
        }),
        version: z.string().meta({
            description: 'Schema version',
        }),
        source: LlmObservabilitySourceSchema.meta({
            description: 'Source of the observability data',
        }),
        modelInfo: z.record(z.string(), z.unknown()).optional().meta({
            description: 'Model information',
        }),
        invocationParams: z.record(z.string(), z.unknown()).optional().meta({
            description: 'Invocation parameters',
        }),
        extra: z.record(z.string(), z.unknown()).optional().meta({
            description: 'Extra metadata',
        }),
        tags: z.array(z.string()).optional().meta({
            description: 'Tags associated with the record',
        }),
    }).meta({
        description: 'Metadata about the observability record',
    }),
    run: LangChainRunSchema.optional().meta({
        description: 'Root LangChain run with recursive child runs',
    }),
    createdAt: z.date().meta({
        description: 'When the run was created',
    }),
}).strip().meta({ ref: 'LLMRunResponse' });
export type LLMRunResponse = z.infer<typeof LLMRunResponseSchema>;

// ── API response wrappers ──────────────────────────

/** Get traces by conversation response schema */
export const GetLLMRunsByConversationResponseSchema = z.object({
    llmRuns: z.array(LLMRunResponseSchema).meta({
        description: 'List of LLM runs',
    }),
    conversationId: z.string().meta({
        description: 'Conversation ID',
    }),
}).strip().meta({ ref: 'GetLLMRunsByConversationResponse' });
export type GetLLMRunsByConversationResponse = z.infer<typeof GetLLMRunsByConversationResponseSchema>;

/** Get LLM run by ID response schema */
export const GetLLMRunByIdResponseSchema = z.object({
    llmRun: LLMRunResponseSchema.meta({
        description: 'LLM run',
    }),
}).strip().meta({ ref: 'GetLLMRunByIdResponse' });
export type GetLLMRunByIdResponse = z.infer<typeof GetLLMRunByIdResponseSchema>;

/** Get traces by message ID response schema */
export const GetLLMRunsByMessageIdResponseSchema = z.object({
    llmRuns: z.array(LLMRunResponseSchema).meta({
        description: 'List of LLM runs',
    }),
    messageId: z.string().meta({
        description: 'Message ID',
    }),
}).strip().meta({ ref: 'GetLLMRunsByMessageIdResponse' });
export type GetLLMRunsByMessageIdResponse = z.infer<typeof GetLLMRunsByMessageIdResponseSchema>;

/** Get LLM runs by business entity response schema */
export const GetLLMRunsByBusinessEntityResponseSchema = z.object({
    llmRuns: z.array(LLMRunResponseSchema).meta({
        description: 'List of LLM runs',
    }),
    businessEntityId: z.string().meta({
        description: 'Business entity identifier',
    }),
}).strip().meta({ ref: 'GetLLMRunsByBusinessEntityResponse' });
export type GetLLMRunsByBusinessEntityResponse = z.infer<typeof GetLLMRunsByBusinessEntityResponseSchema>;

/** Get traces by assistant response schema */
export const GetLLMRunsByAssistantResponseSchema = z.object({
    llmRuns: z.array(LLMRunResponseSchema).meta({
        description: 'List of LLM runs',
    }),
    assistantId: z.string().meta({
        description: 'Assistant identifier',
    }),
}).strip().meta({ ref: 'GetLLMRunsByAssistantResponse' });
export type GetLLMRunsByAssistantResponse = z.infer<typeof GetLLMRunsByAssistantResponseSchema>;

/** Query parameters for observability statistics */
export const LLMStatsQuerySchema = z.object({
    startDate: z.string().optional().meta({
        description: 'Start date in ISO format',
        example: '2024-01-01',
    }),
    endDate: z.string().optional().meta({
        description: 'End date in ISO format',
        example: '2024-12-31',
    }),
}).meta({ ref: 'LLMStatsQuery' });

/** Query parameters for conversation observability */
export const LLMConversationQuerySchema = z.object({
    limit: z.string().or(z.number()).optional().meta({
        description: 'Maximum number of records to return',
        example: '50',
    }),
    before: z.string().optional().meta({
        description: 'Return records before this date (ISO format)',
        example: '2024-01-01T00:00:00Z',
    }),
}).meta({ ref: 'LLMConversationQuery' });