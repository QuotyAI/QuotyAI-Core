import { ObjectId } from 'mongodb';
import type { Run } from '@langchain/core/tracers/base';

/**
 * Pure LangChain run data — one document per run (flat, not nested).
 *
 * This collection is decoupled from any business entity. Correlation
 * with business context is handled by the `trace_sessions` collection
 * via `traceId`.
 *
 * Root runs include `rawRun` (the full LangChain Run tree) for
 * debugging and frontend waterfall rendering. Child runs store only
 * their own data for efficient querying.
 */
export interface LangChainRunDoc {
    _id: ObjectId;
    /** LangChain's run ID (UUID v7 recommended for time ordering). */
    runId: string;
    /** Root run's ID — all runs in a trace share this value. */
    traceId: string;
    /** Parent run's ID — links child runs to their parent. */
    parentRunId?: string;
    /** Hierarchical sort key for ordering runs within a trace. */
    dottedOrder?: string;
    /** Run type: 'llm' | 'chain' | 'tool' | 'retriever' | 'embedding' | 'prompt' | 'parser'. */
    runType: string;
    /** Human-readable name (e.g., 'ChatOpenAI', 'search', 'task_pricing_formula'). */
    name: string;
    /** Run inputs. */
    inputs?: Record<string, unknown>;
    /** Run outputs. */
    outputs?: Record<string, unknown>;
    /** Error message if the run failed. */
    error?: string;
    /** Start time in milliseconds since epoch. */
    startTime: number;
    /** End time in milliseconds since epoch. */
    endTime?: number;
    /** Additional metadata (contains model_info, invocation_params, message_id, etc.). */
    extra?: Record<string, unknown>;
    /** Tags for categorizing the run. */
    tags?: string[];
    /** Serialized representation of the runnable. */
    serialized?: Record<string, unknown>;
    /** Events that occurred during the run. */
    events?: Array<{ name: string; time: string; kwargs?: Record<string, unknown> }>;
    /** Full LangChain Run tree (root runs only) for debugging and frontend rendering. */
    rawRun?: Run;
    createdAt: Date;
}
