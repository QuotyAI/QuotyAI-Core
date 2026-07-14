import { BaseTracer, Run } from '@langchain/core/tracers/base';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import type { LangChainRunDoc } from '../../collections/langchain-runs.collection.js';
import type { LangChainRunsStorage } from '../../storage/langchain-runs.storage.js';

function sanitizeForBson(obj: unknown): unknown {
    if (obj === null || typeof obj !== 'object') return obj;
    if (obj instanceof ObjectId || obj instanceof Date) return obj;

    const seen = new WeakSet<object>();

    const serialize = (value: unknown): unknown => {
        if (value === null || typeof value !== 'object') {
            return typeof value === 'function' ? undefined : value;
        }
        if (value instanceof ObjectId || value instanceof Date) return value;
        if (seen.has(value as object)) return undefined;
        seen.add(value as object);
        if (Array.isArray(value)) return value.map(item => serialize(item));
        const result: Record<string, unknown> = {};
        for (const key of Object.keys(value as Record<string, unknown>)) {
            result[key] = serialize((value as Record<string, unknown>)[key]);
        }
        return result;
    };

    return serialize(obj);
}

/**
 * Decoupled LangChain tracer — writes pure run data to `langchain_runs`.
 *
 * This tracer knows nothing about business entities. The caller
 * (protocol service / agent) creates a `TraceSession` separately
 * for business correlation.
 *
 * - Root runs: stored with `rawRun` (full tree) for debugging
 * - Child runs: stored as flat documents for efficient querying
 */
export class LangChainRunTracer extends BaseTracer {
    name = 'LangChainRunTracer';
    private readonly logger = getLogger('LangChainRunTracer');

    constructor(
        private readonly traceId: string,
        private readonly langChainRunsStorage: LangChainRunsStorage,
    ) {
        super();
    }

    /**
     * Called by BaseTracer only for root runs (no parent_run_id).
     * Stores the full trace tree as a single document with `rawRun`.
     */
    protected async persistRun(run: Run): Promise<void> {
        this.logger.info('.persistRun() called for root run {runId} type={runType} name={name}', {
            runId: run.id,
            runType: run.run_type,
            name: run.name,
        });

        const doc: Omit<LangChainRunDoc, '_id' | 'createdAt'> = {
            runId: run.id,
            traceId: run.trace_id ?? run.id,
            runType: run.run_type,
            name: run.name,
            inputs: sanitizeForBson(run.inputs) as Record<string, unknown> | undefined,
            outputs: sanitizeForBson(run.outputs) as Record<string, unknown> | undefined,
            error: run.error,
            startTime: run.start_time,
            endTime: run.end_time,
            extra: sanitizeForBson(run.extra) as Record<string, unknown> | undefined,
            tags: run.tags,
            dottedOrder: run.dotted_order,
            serialized: sanitizeForBson(run.serialized) as Record<string, unknown> | undefined,
            events: sanitizeForBson(run.events) as typeof doc.events,
            rawRun: sanitizeForBson(run) as Run,
        };

        try {
            await this.langChainRunsStorage.insertRun(doc as any);
            this.logger.info('Root run {runId} persisted successfully', { runId: run.id });
        } catch (err) {
            this.logger.error('Failed to persist LangChain root run {runId}: {error}', { runId: run.id, error: err });
        }
    }

    /**
     * Override _endTrace to persist individual child runs as separate
     * documents. This enables querying by individual run (LLM calls,
     * tool calls, etc.) without traversing nested child_runs.
     */
    protected override async _endTrace(run: Run): Promise<void> {
        this.logger.debug('._endTrace() called runId={runId} parentRunId={parentRunId} runType={runType} name={name}', {
            runId: run.id,
            parentRunId: run.parent_run_id,
            runType: run.run_type,
            name: run.name,
        });

        try {
            if (run.parent_run_id) {
                const childDoc: Omit<LangChainRunDoc, '_id' | 'createdAt'> = {
                    runId: run.id,
                    traceId: run.trace_id ?? this.traceId,
                    parentRunId: run.parent_run_id,
                    dottedOrder: run.dotted_order,
                    runType: run.run_type,
                    name: run.name,
                    inputs: sanitizeForBson(run.inputs) as Record<string, unknown> | undefined,
                    outputs: sanitizeForBson(run.outputs) as Record<string, unknown> | undefined,
                    error: run.error,
                    startTime: run.start_time,
                    endTime: run.end_time,
                    extra: sanitizeForBson(run.extra) as Record<string, unknown> | undefined,
                    tags: run.tags,
                    serialized: sanitizeForBson(run.serialized) as Record<string, unknown> | undefined,
                    events: sanitizeForBson(run.events) as typeof childDoc.events,
                };

                try {
                    await this.langChainRunsStorage.insertRun(childDoc as any);
                    this.logger.debug('Child run {runId} persisted', { runId: run.id });
                } catch (err) {
                    this.logger.error('Failed to persist LangChain child run {runId}: {error}', {
                        runId: run.id,
                        error: err,
                    });
                }
            }
        } catch (err) {
            this.logger.error('Unexpected error in _endTrace for {runId}: {error}', { runId: run.id, error: err });
        }

        try {
            await super._endTrace(run);
        } catch (err) {
            this.logger.error('super._endTrace failed for {runId}: {error}', { runId: run.id, error: err });
        }
    }
}
