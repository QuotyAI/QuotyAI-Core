/**
 * Observability Zod schemas
 *
 * Two tiers of LangChain run schemas:
 * - `LangChainRunDocSchema` — flat document matching `RunCreate` from langsmith/schemas.
 *   Stored in MongoDB. Used by langchain-runs routes for raw run queries.
 * - `LangChainRunSchema` — detailed run with structured messages, generations, usage.
 *   Used by `LLMRunResponse.run` for the LLM observability API.
 *
 * They cannot share a base because `inputs`/`outputs` have fundamentally
 * different shapes (flat KVMap vs structured messages/generations).
 */

import { z } from 'zod';
import { LlmObservabilitySourceSchema } from './enums.schema.js';
import { MongoDbIdParamSchema, KVMapSchema } from './common.schema.js';

// ── LangChain primitive schemas ──────────────────────

/** LangChain run event — matches the structure produced by LangChain runnables. */
export const LangChainRunEventSchema = z.object({
    name: z.string().meta({ description: 'Event name' }),
    time: z.string().meta({ description: 'Event time' }),
    kwargs: KVMapSchema.optional().meta({ description: 'Event keyword arguments' }),
}).meta({ ref: 'LangChainRunEvent' });
export type LangChainRunEvent = z.infer<typeof LangChainRunEventSchema>;

/** LangChain usage metadata — token counts on messages and runs. */
export const LangChainUsageMetadataSchema = z.object({
    input_tokens: z.number().meta({ description: 'Number of input tokens' }),
    output_tokens: z.number().meta({ description: 'Number of output tokens' }),
    total_tokens: z.number().meta({ description: 'Total tokens used' }),
}).meta({ ref: 'LangChainUsageMetadata' });
export type LangChainUsageMetadata = z.infer<typeof LangChainUsageMetadataSchema>;

/** Tool call within a LangChain AI message. */
export const LangChainToolCallSchema = z.object({
    id: z.string().meta({ description: 'Unique identifier for the tool call' }),
    name: z.string().meta({ description: 'Name of the tool being called' }),
    args: KVMapSchema.meta({ description: 'Arguments passed to the tool' }),
    type: z.string().optional().meta({ description: 'Type of tool call' }),
}).meta({ ref: 'LangChainToolCall' });
export type LangChainToolCall = z.infer<typeof LangChainToolCallSchema>;

/** LangChain message (Human, AI, System, Tool). */
export const LangChainMessageSchema = z.object({
    lc_serializable: z.boolean().optional().meta({ description: 'Whether the message is serializable' }),
    lc_kwargs: KVMapSchema.optional().meta({ description: 'Serialization keyword arguments' }),
    lc_namespace: z.array(z.string()).optional().meta({ description: 'LangChain namespace for the message type' }),
    id: z.string().optional().meta({ description: 'Message ID' }),
    name: z.string().optional().meta({ description: 'Message name' }),
    kwargs: KVMapSchema.optional().meta({ description: 'Message kwargs (may contain content/contentBlocks)' }),
    content: z.union([z.string(), z.array(z.unknown())]).optional().meta({ description: 'Message content (string or content blocks)' }),
    additional_kwargs: KVMapSchema.optional().meta({ description: 'Additional keyword arguments' }),
    response_metadata: KVMapSchema.optional().meta({ description: 'Response metadata' }),
    type: z.string().optional().meta({ description: 'Message type (human, ai, system, tool)' }),
    tool_calls: z.array(LangChainToolCallSchema).optional().meta({ description: 'Tool calls within an AI message' }),
    invalid_tool_calls: z.array(z.unknown()).optional().meta({ description: 'Invalid tool calls' }),
    usage_metadata: LangChainUsageMetadataSchema.optional().meta({ description: 'Token usage metadata for the message' }),
}).meta({ ref: 'LangChainMessage' });
export type LangChainMessage = z.infer<typeof LangChainMessageSchema>;

// ── Business context schema ──────────────────────────

/**
 * Business context snapshot on a LangChain run document.
 * Root runs carry full context; child runs carry minimal context.
 */
export const BusinessContextSchema = z.object({
    tenantId: MongoDbIdParamSchema,
    businessEntityId: MongoDbIdParamSchema,
    agentType: z.string().optional(),
    agentDescription: z.string().optional(),
}).meta({ ref: 'BusinessContext' });
export type BusinessContext = z.infer<typeof BusinessContextSchema>;

// ── LangChain run document schema (flat, DB storage) ──

/**
 * Zod schema for `LangChainRunDoc` — the MongoDB document.
 *
 * Matches `RunCreate` from `langsmith/schemas`. Fields use snake_case
 * to align with the official LangChain persistence DTO.
 *
 * The root run (parent_run_id absent) IS the trace session — its
 * businessContext carries tenant/agent metadata.
 */
export const LangChainRunDocSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Document ID' }),
    id: z.string().optional().meta({ description: 'Run ID (from RunCreate)' }),
    name: z.string().meta({ description: 'Run name' }),
    start_time: z.union([z.number(), z.string()]).optional().meta({ description: 'Start time' }),
    run_type: z.string().meta({ description: 'Run type: llm | chain | tool | retriever | embedding | prompt | parser' }),
    end_time: z.union([z.number(), z.string()]).optional().meta({ description: 'End time' }),
    extra: KVMapSchema.optional().meta({ description: 'Additional metadata' }),
    error: z.string().optional().meta({ description: 'Error message if the run failed' }),
    serialized: KVMapSchema.optional().meta({ description: 'Serialized representation' }),
    events: z.array(LangChainRunEventSchema).optional().meta({ description: 'Events that occurred during the run' }),
    inputs: KVMapSchema.meta({ description: 'Run inputs' }),
    outputs: KVMapSchema.optional().meta({ description: 'Run outputs' }),
    reference_example_id: z.string().optional().meta({ description: 'Reference example ID' }),
    parent_run_id: z.string().optional().meta({ description: "Parent run's ID" }),
    tags: z.array(z.string()).optional().meta({ description: 'Tags for categorizing the run' }),
    trace_id: z.string().optional().meta({ description: 'Root run ID — all runs in a trace share this value' }),
    dotted_order: z.string().optional().meta({ description: 'Hierarchical sort key for ordering runs within a trace' }),
    attachments: KVMapSchema.optional().meta({ description: 'Attachments' }),
    revision_id: z.string().optional().meta({ description: 'Revision ID' }),
    session_name: z.string().optional().meta({ description: 'Project/session name' }),
    businessContext: BusinessContextSchema.optional().meta({ description: 'Business context (root runs: full, child runs: minimal)' }),
    createdAt: z.date().meta({ description: 'When the document was created' }),
}).strip().meta({ ref: 'LangChainRunDoc' });
export type LangChainRunDocShape = z.infer<typeof LangChainRunDocSchema>;

// ── LangChain run detail sub-schemas (API response) ──

/** Token usage in LLM output (camelCase fields from LangChain runtime). */
export const LangChainTokenUsageSchema = z.object({
    promptTokens: z.number().optional().meta({ description: 'Prompt tokens' }),
    completionTokens: z.number().optional().meta({ description: 'Completion tokens' }),
    totalTokens: z.number().optional().meta({ description: 'Total tokens' }),
}).meta({ ref: 'LangChainTokenUsage' });
export type LangChainTokenUsage = z.infer<typeof LangChainTokenUsageSchema>;

/** LLM output metadata — wraps token usage. */
export const LangChainLlmOutputSchema = z.object({
    tokenUsage: LangChainTokenUsageSchema.optional().meta({ description: 'Token usage' }),
}).meta({ ref: 'LangChainLlmOutput' });
export type LangChainLlmOutput = z.infer<typeof LangChainLlmOutputSchema>;

/** Single generation within an LLM run output. */
export const LangChainGenerationSchema = z.object({
    text: z.string().optional().meta({ description: 'Generated text' }),
    message: LangChainMessageSchema.optional().meta({ description: 'Generated message' }),
    generationInfo: KVMapSchema.optional().meta({ description: 'Generation info' }),
}).meta({ ref: 'LangChainGeneration' });
export type LangChainGeneration = z.infer<typeof LangChainGenerationSchema>;

/** Structured inputs for a LangChain run (messages + catchall). */
export const LangChainRunInputsSchema = z.object({
    messages: z.array(LangChainMessageSchema).optional().meta({ description: 'Input messages' }),
}).catchall(z.unknown()).optional().meta({ ref: 'LangChainRunInputs' });
export type LangChainRunInputs = z.infer<typeof LangChainRunInputsSchema>;

/** Structured outputs for a LangChain run (messages, generations, llmOutput + catchall). */
export const LangChainRunOutputsSchema = z.object({
    messages: z.array(LangChainMessageSchema).optional().meta({ description: 'Output messages' }),
    generations: z.array(z.array(LangChainGenerationSchema)).optional().meta({ description: 'LLM generations' }),
    llmOutput: LangChainLlmOutputSchema.optional().meta({ description: 'LLM output metadata' }),
    output: z.unknown().optional().meta({ description: 'Generic output value' }),
}).catchall(z.unknown()).optional().meta({ ref: 'LangChainRunOutputs' });
export type LangChainRunOutputs = z.infer<typeof LangChainRunOutputsSchema>;

// ── LangChain run detail schema (API response) ──────

/**
 * Detailed LangChain run schema with structured messages, generations, usage.
 *
 * NOTE: child_runs is `z.array(z.unknown())` to avoid `z.lazy()` which
 * causes hono-openapi / zod-to-json-schema to produce unresolved $defs.
 */
export const LangChainRunSchema = z.object({
    id: z.string().meta({ description: 'Unique identifier for this run' }),
    name: z.string().meta({ description: 'Name of the run' }),
    parent_run_id: z.string().optional().meta({ description: 'Parent run ID' }),
    start_time: z.number().meta({ description: 'Start time in milliseconds since epoch' }),
    end_time: z.number().optional().meta({ description: 'End time in milliseconds since epoch' }),
    _serialized_start_time: z.string().optional().meta({ description: 'Serialized start time in ISO format' }),
    serialized: KVMapSchema.optional().meta({ description: 'Serialized representation of the runnable' }),
    events: z.array(LangChainRunEventSchema).optional().meta({ description: 'Events that occurred during the run' }),
    inputs: LangChainRunInputsSchema,
    outputs: LangChainRunOutputsSchema,
    usage_metadata: LangChainUsageMetadataSchema.optional().meta({ description: 'Token usage metadata for the run' }),
    execution_order: z.number().meta({ description: 'Execution order within the parent run' }),
    child_execution_order: z.number().meta({ description: 'Child execution order' }),
    run_type: z.string().meta({ description: 'Run type (llm, tool, chain, retriever, etc.)' }),
    child_runs: z.array(z.unknown()).optional().meta({ description: 'Nested child runs' }),
    extra: KVMapSchema.optional().meta({ description: 'Additional metadata/extra data' }),
    tags: z.array(z.string()).optional().meta({ description: 'Tags associated with the run' }),
    trace_id: z.string().optional().meta({ description: 'Trace ID for distributed tracing' }),
    dotted_order: z.string().optional().meta({ description: 'Dotted order for hierarchical ordering' }),
    reference_example_id: z.string().optional().meta({ description: 'Reference example ID' }),
}).strip().meta({ ref: 'LangChainRun' });
export type LangChainRun = z.infer<typeof LangChainRunSchema>;

// ── LLM run response (mapped from LangChainRunDoc) ──

/** Metadata envelope on the LLM run API response. */
export const LLMRunResponseMetadataSchema = z.object({
    timestamp: z.date().meta({ description: 'When the document was created' }),
    version: z.string().meta({ description: 'Schema version' }),
    source: LlmObservabilitySourceSchema.meta({ description: 'Source of the observability data' }),
    provider: z.string().optional().meta({ description: 'LLM provider (from extra.metadata.ls_provider)' }),
    model: z.string().optional().meta({ description: 'Model name (from extra.metadata.ls_model_name)' }),
    modelInfo: KVMapSchema.optional().meta({ description: 'Model information' }),
    invocationParams: KVMapSchema.optional().meta({ description: 'Invocation parameters' }),
    extra: KVMapSchema.optional().meta({ description: 'Extra metadata' }),
    tags: z.array(z.string()).optional().meta({ description: 'Tags associated with the record' }),
}).meta({ ref: 'LLMRunResponseMetadata' });
export type LLMRunResponseMetadata = z.infer<typeof LLMRunResponseMetadataSchema>;

/**
 * LLM run response schema.
 *
 * Business context (tenant, agent) comes from `LangChainRunDoc.businessContext`.
 * LLM config (provider, model) comes from the run's `extra.metadata`.
 */
export const LLMRunResponseSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Run document ID' }),
    runName: z.string().optional().meta({ description: 'Human-readable run name (from LangChain run)' }),
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant identifier (from businessContext)' }),
    businessEntityId: MongoDbIdParamSchema.meta({ description: 'Business entity identifier (from businessContext)' }),
    agentType: z.string().optional().meta({ description: 'Agent type (from businessContext)' }),
    agentDescription: z.string().optional().meta({ description: 'Agent description (from businessContext)' }),
    traceId: z.string().optional().meta({ description: 'Root trace ID (links all runs in a trace)' }),
    metadata: LLMRunResponseMetadataSchema,
    run: LangChainRunSchema.optional().meta({ description: 'LangChain run data (RunCreate DTO)' }),
    createdAt: z.date().meta({ description: 'When the document was created' }),
}).strip().meta({ ref: 'LLMRunResponse' });
export type LLMRunResponse = z.infer<typeof LLMRunResponseSchema>;

// ── LLM run API response wrappers ───────────────────

/** Get LLM run by ID response */
export const GetLLMRunByIdResponseSchema = z.object({
    llmRun: LLMRunResponseSchema.meta({ description: 'LLM run' }),
}).strip().meta({ ref: 'GetLLMRunByIdResponse' });
export type GetLLMRunByIdResponse = z.infer<typeof GetLLMRunByIdResponseSchema>;

/** Get LLM runs by message ID response */
export const GetLLMRunsByMessageIdResponseSchema = z.object({
    llmRuns: z.array(LLMRunResponseSchema).meta({ description: 'List of LLM runs' }),
    messageId: z.string().meta({ description: 'Message ID' }),
}).strip().meta({ ref: 'GetLLMRunsByMessageIdResponse' });
export type GetLLMRunsByMessageIdResponse = z.infer<typeof GetLLMRunsByMessageIdResponseSchema>;

/** Get LLM runs by business entity response */
export const GetLLMRunsByBusinessEntityResponseSchema = z.object({
    llmRuns: z.array(LLMRunResponseSchema).meta({ description: 'List of LLM runs' }),
    businessEntityId: z.string().meta({ description: 'Business entity identifier' }),
}).strip().meta({ ref: 'GetLLMRunsByBusinessEntityResponse' });
export type GetLLMRunsByBusinessEntityResponse = z.infer<typeof GetLLMRunsByBusinessEntityResponseSchema>;

/** Query parameters for observability listing */
export const LLMConversationQuerySchema = z.object({
    limit: z.string().or(z.number()).optional().meta({ description: 'Maximum number of records to return' }),
    before: z.string().optional().meta({ description: 'Return records before this date (ISO format)' }),
}).meta({ ref: 'LLMConversationQuery' });

// ── LangChain run API response wrappers ─────────────

/** Get LangChain runs by trace ID response */
export const GetLangChainRunsByTraceIdResponseSchema = z.object({
    runs: z.array(LangChainRunDocSchema).meta({ description: 'LangChain runs ordered by dottedOrder' }),
    traceId: z.string().meta({ description: 'Trace ID' }),
}).strip().meta({ ref: 'GetLangChainRunsByTraceIdResponse' });

/** Get LangChain runs by trace ID and type response */
export const GetLangChainRunsByTraceIdAndTypeResponseSchema = z.object({
    runs: z.array(LangChainRunDocSchema).meta({ description: 'LangChain runs of the specified type' }),
    traceId: z.string().meta({ description: 'Trace ID' }),
    runType: z.string().meta({ description: 'Run type filter' }),
}).strip().meta({ ref: 'GetLangChainRunsByTraceIdAndTypeResponse' });

/** Get LangChain run by run ID response */
export const GetLangChainRunByRunIdResponseSchema = z.object({
    run: LangChainRunDocSchema.meta({ description: 'LangChain run document' }),
}).strip().meta({ ref: 'GetLangChainRunByRunIdResponse' });

/** Get LangChain child runs response */
export const GetLangChainChildRunsResponseSchema = z.object({
    runs: z.array(LangChainRunDocSchema).meta({ description: 'Child runs' }),
    parentRunId: z.string().meta({ description: 'Parent run ID' }),
}).strip().meta({ ref: 'GetLangChainChildRunsResponse' });

/** Get LangChain runs by message ID response */
export const GetLangChainRunsByMessageIdResponseSchema = z.object({
    runs: z.array(LangChainRunDocSchema).meta({ description: 'Runs associated with the message' }),
    messageId: z.string().meta({ description: 'Message ID' }),
}).strip().meta({ ref: 'GetLangChainRunsByMessageIdResponse' });

/** Get trace detail (root run + all runs in trace) response */
export const GetTraceDetailResponseSchema = z.object({
    rootRun: LangChainRunDocSchema.nullable().meta({ description: 'Root run (IS the trace session)' }),
    runs: z.array(LangChainRunDocSchema).meta({ description: 'All LangChain runs for this trace' }),
    traceId: z.string().meta({ description: 'Trace ID' }),
}).strip().meta({ ref: 'GetTraceDetailResponse' });
