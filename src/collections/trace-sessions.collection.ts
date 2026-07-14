import { ObjectId } from 'mongodb';
import type { UnifiedConversationId } from './omnichannel.collections';
import type { LLMProvider } from '../schemas/enums.schema';
import type { LlmSelectionStrategy } from './byok.collections';

/**
 * Business correlation layer — one document per user interaction / agent invocation.
 *
 * This collection links LangChain trace data to business entities without
 * embedding business context into the tracing data itself.
 *
 * The tracer writes to `langchain_runs`; the caller (protocol service / agent)
 * creates and updates this document.
 */
export type TraceSessionAgentType = 'chat-assistant' | 'skills-builder' | 'voice-assistant' | string;

export interface TraceSessionDoc {
    _id: ObjectId;
    // ── Business context ─────────────────────────────────
    tenantId: ObjectId;
    businessEntityId: ObjectId;
    agentType: TraceSessionAgentType;
    agentId?: ObjectId;
    agentDescription?: string;
    // ── LangChain correlation ────────────────────────────
    /** The top-level LangChain run ID (root run). */
    rootRunId: string;
    /** Same as rootRunId — used to join with langchain_runs.traceId. */
    traceId: string;
    // ── LLM config snapshot ──────────────────────────────
    llmProvider?: LLMProvider;
    llmModel?: string;
    llmBaseUrl?: string;
    llmSelectionStrategy?: LlmSelectionStrategy;
    llmModelConfigCount?: number;
    llmModelConfigId?: ObjectId;
    llmOverrideId?: ObjectId;
    // ── Entity-specific correlation ──────────────────────
    correlationConversationId?: UnifiedConversationId;
    assistantPipelineRunId?: ObjectId;
    assistantBuildId?: ObjectId;
    threadId?: string;
    // ── Status & timing ──────────────────────────────────
    status: 'running' | 'completed' | 'failed';
    startTime: number;
    endTime?: number;
    createdAt: Date;
    deletedAt?: Date;
}
