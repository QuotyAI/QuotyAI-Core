/** LangChain Runs & Trace Sessions Zod schemas */

import { z } from 'zod';
import { MongoDbIdParamSchema, UnifiedConversationIdSchema } from './common.schema.js';
import { LLMProviderSchema, LlmSelectionStrategySchema, LlmObservabilitySourceSchema } from './enums.schema.js';
import { LangChainRunSchema, LLMConfigSchema } from './llm-observability.schema.js';

// ── LangChain Run Doc (flat, decoupled) ─────────────

/** LangChain run document (flat, per-run storage) */
export const LangChainRunDocSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Document ID' }),
    runId: z.string().meta({ description: "LangChain's run ID (UUID v7)" }),
    traceId: z.string().meta({ description: "Root run's ID — all runs in a trace share this value" }),
    parentRunId: z.string().optional().meta({ description: "Parent run's ID" }),
    dottedOrder: z.string().optional().meta({ description: 'Hierarchical sort key' }),
    runType: z.string().meta({ description: 'Run type: llm | chain | tool | retriever | embedding | prompt | parser' }),
    name: z.string().meta({ description: 'Human-readable name (e.g., ChatOpenAI, search)' }),
    inputs: z.record(z.string(), z.unknown()).optional().meta({ description: 'Run inputs' }),
    outputs: z.record(z.string(), z.unknown()).optional().meta({ description: 'Run outputs' }),
    error: z.string().optional().meta({ description: 'Error message if the run failed' }),
    startTime: z.number().meta({ description: 'Start time in milliseconds since epoch' }),
    endTime: z.number().optional().meta({ description: 'End time in milliseconds since epoch' }),
    extra: z.record(z.string(), z.unknown()).optional().meta({ description: 'Additional metadata' }),
    tags: z.array(z.string()).optional().meta({ description: 'Tags for categorizing the run' }),
    serialized: z.record(z.string(), z.unknown()).optional().meta({ description: 'Serialized representation' }),
    events: z.array(z.object({
        name: z.string(),
        time: z.string(),
        kwargs: z.record(z.string(), z.unknown()).optional(),
    })).optional().meta({ description: 'Events that occurred during the run' }),
    rawRun: LangChainRunSchema.optional().meta({ description: 'Full LangChain Run tree (root runs only)' }),
    createdAt: z.date().meta({ description: 'When the document was created' }),
}).strip().meta({ ref: 'LangChainRunDoc' });
export type LangChainRunDoc = z.infer<typeof LangChainRunDocSchema>;

// ── Trace Session Doc ───────────────────────────────

/** Trace session document (business correlation layer) */
export const TraceSessionDocSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Document ID' }),
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant identifier' }),
    businessEntityId: MongoDbIdParamSchema.meta({ description: 'Business entity identifier' }),
    agentType: z.string().meta({ description: 'Agent type: chat-assistant | skills-builder | voice-assistant' }),
    agentId: MongoDbIdParamSchema.optional().meta({ description: 'Agent identifier' }),
    agentDescription: z.string().optional().meta({ description: 'Agent description' }),
    rootRunId: z.string().meta({ description: 'The top-level LangChain run ID' }),
    traceId: z.string().meta({ description: 'Same as rootRunId — used to join with langchain_runs.traceId' }),
    llmProvider: LLMProviderSchema.optional().meta({ description: 'LLM provider' }),
    llmModel: z.string().optional().meta({ description: 'Model name/identifier' }),
    llmBaseUrl: z.string().optional().meta({ description: 'Base URL for the LLM API' }),
    llmSelectionStrategy: LlmSelectionStrategySchema.optional().meta({ description: 'Selection strategy: priority or loop' }),
    llmModelConfigCount: z.number().optional().meta({ description: 'Number of model configs in the override' }),
    llmModelConfigId: MongoDbIdParamSchema.optional().meta({ description: 'LLM model config ID' }),
    llmOverrideId: MongoDbIdParamSchema.optional().meta({ description: 'LLM config override ID' }),
    correlationConversationId: UnifiedConversationIdSchema.optional().meta({ description: 'Conversation identifier' }),
    assistantPipelineRunId: MongoDbIdParamSchema.optional().meta({ description: 'Reference to the pipeline run' }),
    assistantBuildId: MongoDbIdParamSchema.optional().meta({ description: 'Build identifier' }),
    threadId: z.string().optional().meta({ description: 'Thread identifier' }),
    status: z.enum(['running', 'completed', 'failed']).meta({ description: 'Session status' }),
    startTime: z.number().meta({ description: 'Start time in milliseconds since epoch' }),
    endTime: z.number().optional().meta({ description: 'End time in milliseconds since epoch' }),
    createdAt: z.date().meta({ description: 'When the document was created' }),
    deletedAt: z.date().optional().meta({ description: 'Soft delete timestamp' }),
}).strip().meta({ ref: 'TraceSessionDoc' });
export type TraceSessionDoc = z.infer<typeof TraceSessionDocSchema>;

// ── API response wrappers ──────────────────────────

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

/** Get trace detail (joined view: session + runs) response */
export const GetTraceDetailResponseSchema = z.object({
    session: TraceSessionDocSchema.nullable().meta({ description: 'Trace session (business context)' }),
    runs: z.array(LangChainRunDocSchema).meta({ description: 'All LangChain runs for this trace' }),
    traceId: z.string().meta({ description: 'Trace ID' }),
}).strip().meta({ ref: 'GetTraceDetailResponse' });

// ── Trace Sessions response wrappers ───────────────

/** Get trace sessions by business entity response */
export const GetTraceSessionsByBusinessEntityResponseSchema = z.object({
    sessions: z.array(TraceSessionDocSchema).meta({ description: 'Trace sessions' }),
    businessEntityId: z.string().meta({ description: 'Business entity ID' }),
}).strip().meta({ ref: 'GetTraceSessionsByBusinessEntityResponse' });

/** Get trace sessions by conversation response */
export const GetTraceSessionsByConversationResponseSchema = z.object({
    sessions: z.array(TraceSessionDocSchema).meta({ description: 'Trace sessions' }),
    conversationId: z.string().meta({ description: 'Conversation ID' }),
}).strip().meta({ ref: 'GetTraceSessionsByConversationResponse' });

/** Get trace sessions by thread ID response */
export const GetTraceSessionsByThreadIdResponseSchema = z.object({
    sessions: z.array(TraceSessionDocSchema).meta({ description: 'Trace sessions' }),
    threadId: z.string().meta({ description: 'Thread ID' }),
}).strip().meta({ ref: 'GetTraceSessionsByThreadIdResponse' });

/** Get trace session by trace ID response */
export const GetTraceSessionByTraceIdResponseSchema = z.object({
    session: TraceSessionDocSchema.meta({ description: 'Trace session' }),
}).strip().meta({ ref: 'GetTraceSessionByTraceIdResponse' });

/** Get trace session by pipeline run ID response */
export const GetTraceSessionByPipelineRunIdResponseSchema = z.object({
    session: TraceSessionDocSchema.meta({ description: 'Trace session' }),
}).strip().meta({ ref: 'GetTraceSessionByPipelineRunIdResponse' });
