import { injectable } from 'tsyringe';
import { BaseTracer, Run } from '@langchain/core/tracers/base';
import type { LangchainObservabilityContext, LangchainObservabilityRunDoc } from '../../collections/observability.collections.js';
import type { LangChainRunDoc } from '../../collections/langchain-runs.collection.js';
import type { TraceSessionDoc } from '../../collections/trace-sessions.collection.js';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { uuid7 } from 'langsmith';
import { NativeInboxChannelType, LlmObservabilitySource } from '../../schemas/enums.schema.js';
import { ObservabilityStorage } from '../../storage/observability-storage.js';
import { LangChainRunsStorage } from '../../storage/langchain-runs.storage.js';
import { TraceSessionsStorage } from '../../storage/trace-sessions.storage.js';
import { LangChainRunTracer } from './langchain-run-tracer.js';
import {
    LLMRunResponse,
    LLMConfig,
    LangChainRunSchema
} from '../../schemas/llm-observability.schema.js';

function sanitizeForBson(obj: unknown): unknown {
    if (obj === null || typeof obj !== 'object') {
        return obj;
    }

    if (obj instanceof ObjectId || obj instanceof Date) {
        return obj;
    }

    const seen = new WeakSet<object>();

    const serialize = (value: unknown): unknown => {
        if (value === null || typeof value !== 'object') {
            if (typeof value === 'function') {
                return undefined;
            }
            return value;
        }

        if (value instanceof ObjectId || value instanceof Date) {
            return value;
        }

        if (seen.has(value as object)) {
            return undefined;
        }

        seen.add(value as object);

        if (Array.isArray(value)) {
            return value.map(item => serialize(item));
        }

        const result: Record<string, unknown> = {};
        for (const key of Object.keys(value as Record<string, unknown>)) {
            result[key] = serialize((value as Record<string, unknown>)[key]);
        }

        return result;
    };

    return serialize(obj);
}

@injectable()
class QuotyAILangsmithTracer extends BaseTracer {
    name = 'QuotyAILangsmithTracer';
    private readonly logger = getLogger(QuotyAILangsmithTracer.name);

    constructor(
        private readonly context: LangchainObservabilityContext,
        private readonly observabilityStorage: ObservabilityStorage,
    ) {
        super();
    }

    /**
     * Called by BaseTracer only for root runs (no parent_run_id).
     * Stores the full trace tree as a single document.
     */
    protected async persistRun(run: Run): Promise<void> {
        const now = new Date();
        const doc: LangchainObservabilityRunDoc = {
            ...this.context,
            langchainRawRun: sanitizeForBson(run) as Run,
            traceId: run.trace_id ?? run.id,
            createdAt: now,
        };

        try {
            await this.observabilityStorage.insertObservabilityRunDoc(doc);
        } catch (err) {
            this.logger.error('Failed to persist LangChain root run: {error}', { error: err });
        }
    }

    /**
     * Override _endTrace to persist individual child LLM runs as separate
     * documents. This enables querying by individual LLM call (message_id,
     * model, etc.) without traversing the nested child_runs tree.
     *
     * Root runs are still handled by persistRun() above.
     */
    protected override async _endTrace(run: Run): Promise<void> {
        // Persist child LLM runs as separate documents for queryable indexing
        if (run.run_type === 'llm' && run.parent_run_id) {
            const childDoc: LangchainObservabilityRunDoc = {
                ...this.context,
                langchainRawRun: sanitizeForBson(run) as Run,
                langchainRunId: run.id,
                traceId: run.trace_id,
                createdAt: new Date(),
            };

            try {
                await this.observabilityStorage.insertObservabilityRunDoc(childDoc);
            } catch (err) {
                this.logger.error('Failed to persist LangChain child LLM run {runId}: {error}', {
                    runId: run.id,
                    error: err,
                });
            }
        }

        await super._endTrace(run);
    }
}

@injectable()
export class LangchainObservabilityService {
    private readonly logger = getLogger(LangchainObservabilityService.name);

    constructor(
        private readonly observabilityStorage: ObservabilityStorage,
        private readonly langChainRunsStorage: LangChainRunsStorage,
        private readonly traceSessionsStorage: TraceSessionsStorage,
    ) {
        this.logger.info('LangchainObservabilityService initialized with local MongoDB storage');
    }

    // ── Legacy tracer (backward compat) ─────────────────

    createTracer(context: LangchainObservabilityContext): QuotyAILangsmithTracer {
        return new QuotyAILangsmithTracer(context, this.observabilityStorage);
    }

    // ── Decoupled tracer (new architecture) ──────────────

    /**
     * Create a tracer that writes pure LangChain run data to `langchain_runs`.
     * The caller should create a `TraceSession` separately for business correlation.
     */
    createDecoupledTracer(traceId: string): LangChainRunTracer {
        return new LangChainRunTracer(traceId, this.langChainRunsStorage);
    }

    /**
     * Generate a UUID v7 run ID (time-ordered) suitable for use as
     * a LangChain root run ID. UUID v7 preserves time ordering in
     * dotted_order calculations.
     */
    generateRunId(): string {
        return uuid7();
    }

    /**
     * Create both a TraceSession and a decoupled tracer in one call.
     * Returns the session, tracer, and traceId for convenience.
     * The traceId and rootRunId are generated internally — do not pass them.
     */
    async createTraceSessionAndTracer(input: Omit<import('../../storage/trace-sessions.storage.js').CreateTraceSessionInput, 'traceId' | 'rootRunId'>): Promise<{ session: TraceSessionDoc; tracer: LangChainRunTracer; traceId: string }> {
        const traceId = this.generateRunId();
        const session = await this.traceSessionsStorage.createSession({ ...input, traceId, rootRunId: traceId });
        const tracer = this.createDecoupledTracer(traceId);
        return { session, tracer, traceId };
    }

    // ── Trace session queries ───────────────────────────

    async createTraceSession(input: import('../../storage/trace-sessions.storage.js').CreateTraceSessionInput): Promise<TraceSessionDoc> {
        return this.traceSessionsStorage.createSession(input);
    }

    async updateTraceSession(traceId: string, updates: Partial<Pick<TraceSessionDoc, 'status' | 'endTime' | 'deletedAt'>>): Promise<boolean> {
        return this.traceSessionsStorage.updateSession(traceId, updates);
    }

    async getTraceSessionByTraceId(traceId: string): Promise<TraceSessionDoc | null> {
        return this.traceSessionsStorage.findSessionByTraceId(traceId);
    }

    async getTraceSessionsByBusinessEntity(
        tenantId: ObjectId,
        businessEntityId: ObjectId,
        options?: { limit?: number; before?: Date },
    ): Promise<TraceSessionDoc[]> {
        return this.traceSessionsStorage.findSessionsByBusinessEntity(tenantId, businessEntityId, options);
    }

    async getTraceSessionsByConversation(
        tenantId: ObjectId,
        conversationId: string,
        options?: { limit?: number; before?: Date },
    ): Promise<TraceSessionDoc[]> {
        return this.traceSessionsStorage.findSessionsByConversation(tenantId, conversationId, options);
    }

    async getTraceSessionsByThreadId(threadId: string): Promise<TraceSessionDoc[]> {
        return this.traceSessionsStorage.findSessionsByThreadId(threadId);
    }

    async getTraceSessionByPipelineRunId(pipelineRunId: ObjectId): Promise<TraceSessionDoc | null> {
        return this.traceSessionsStorage.findSessionByPipelineRunId(pipelineRunId);
    }

    // ── Decoupled run queries ───────────────────────────

    async getRunsByTraceId(traceId: string): Promise<LangChainRunDoc[]> {
        return this.langChainRunsStorage.findRunsByTraceId(traceId);
    }

    async getRunsByTraceIdAndType(traceId: string, runType: string): Promise<LangChainRunDoc[]> {
        return this.langChainRunsStorage.findRunsByTraceIdAndType(traceId, runType);
    }

    async getRunByRunId(runId: string): Promise<LangChainRunDoc | null> {
        return this.langChainRunsStorage.findRunByRunId(runId);
    }

    async getChildRuns(parentRunId: string): Promise<LangChainRunDoc[]> {
        return this.langChainRunsStorage.findChildRuns(parentRunId);
    }

    async getRunsByMessageId(messageId: string): Promise<LangChainRunDoc[]> {
        return this.langChainRunsStorage.findRunsByMessageId(messageId);
    }

    /**
     * Get a trace with all its runs (flat, ordered by dottedOrder).
     * Returns both the business context (session) and the LangChain runs.
     */
    async getTraceDetail(traceId: string): Promise<{ session: TraceSessionDoc | null; runs: LangChainRunDoc[] }> {
        const [session, runs] = await Promise.all([
            this.traceSessionsStorage.findSessionByTraceId(traceId),
            this.langChainRunsStorage.findRunsByTraceId(traceId),
        ]);
        return { session, runs };
    }

    // ── Legacy queries (backward compat) ────────────────

    private mapToLLMRunResponse(doc: LangchainObservabilityRunDoc): LLMRunResponse {
        const run = doc.langchainRawRun;
        const extraMeta = (run.extra as Record<string, unknown>)?.metadata as Record<string, unknown> ?? {};

        const conversationId = doc.correlationConversationId ?? { channel: NativeInboxChannelType.WHATSAPP, value: '' };

        const llmConfig: LLMConfig = {
            provider: doc.llmProvider,
            model: doc.llmModel,
            baseUrl: doc.llmBaseUrl,
            selectionStrategy: doc.llmSelectionStrategy,
            modelConfigCount: doc.llmModelConfigCount,
            llmModelConfigId: doc.llmModelConfigId,
            llmOverrideId: doc.llmOverrideId,
        };

        const metadata = {
            timestamp: doc.createdAt,
            version: '1.0',
            source: LlmObservabilitySource.LANGCHAIN,
            modelInfo: extraMeta.model_info as Record<string, unknown> | undefined,
            invocationParams: (run.extra as Record<string, unknown>)?.invocation_params as Record<string, unknown> | undefined,
            extra: extraMeta,
            tags: run.tags as string[] | undefined,
        };

        return {
            _id: doc._id!,
            runName: run.name as string | undefined,
            tenantId: doc.tenantId,
            businessEntityId: doc.businessEntityId,
            assistantBuildId: doc.assistantBuildId ?? undefined,
            llmAgentId: doc.llmAgentId,
            llmAgentDescription: doc.llmAgentDescription,
            assistantPipelineRunId: doc.assistantPipelineRunId,
            conversationId,
            messageId: extraMeta.message_id as string | undefined,
            channelType: conversationId.channel,
            llmConfig,
            metadata,
            run: LangChainRunSchema.parse(run),
            createdAt: doc.createdAt,
        };
    }

    async getByConversation(
        tenantId: ObjectId,
        conversationId: string,
        options?: { limit?: number; before?: Date },
    ): Promise<LLMRunResponse[]> {
        const docs = await this.observabilityStorage.findObservabilityRunsByConversation(tenantId, conversationId, options);
        return docs.map((doc) => this.mapToLLMRunResponse(doc));
    }

    async getById(tenantId: ObjectId, traceId: string): Promise<LLMRunResponse | null> {
        const doc = await this.observabilityStorage.findObservabilityRunById(tenantId, new ObjectId(traceId));
        return doc ? this.mapToLLMRunResponse(doc) : null;
    }

    async getByMessageId(tenantId: ObjectId, messageId: string): Promise<LLMRunResponse[]> {
        const docs = await this.observabilityStorage.findObservabilityRunsByMessageId(tenantId, messageId);
        return docs.map((doc) => this.mapToLLMRunResponse(doc));
    }

    async getByPipelineRunId(tenantId: ObjectId, runId: string): Promise<LLMRunResponse[]> {
        const docs = await this.observabilityStorage.findObservabilityRunsByPipelineRunId(tenantId, new ObjectId(runId));
        return docs.map((doc) => this.mapToLLMRunResponse(doc));
    }

    async getByTraceId(tenantId: ObjectId, traceId: string): Promise<LLMRunResponse[]> {
        const docs = await this.observabilityStorage.findObservabilityRunsByTraceId(tenantId, traceId);
        return docs.map((doc) => this.mapToLLMRunResponse(doc));
    }

    async getByLangchainRunId(tenantId: ObjectId, langchainRunId: string): Promise<LLMRunResponse | null> {
        const doc = await this.observabilityStorage.findObservabilityRunByLangchainRunId(tenantId, langchainRunId);
        return doc ? this.mapToLLMRunResponse(doc) : null;
    }

    async getByBusinessEntity(
        tenantId: ObjectId,
        businessEntityId: ObjectId,
        options?: { limit?: number; before?: Date },
    ): Promise<LLMRunResponse[]> {
        const docs = await this.observabilityStorage.findObservabilityRunsByBusinessEntity(tenantId, businessEntityId, options);
        return docs.map((doc) => this.mapToLLMRunResponse(doc));
    }

    async getByBusinessEntityId(
        tenantId: ObjectId,
        businessEntityId: ObjectId,
        options?: { limit?: number; before?: Date },
    ): Promise<LLMRunResponse[]> {
        const docs = await this.observabilityStorage.findObservabilityRunsByBusinessEntityId(tenantId, businessEntityId, options);
        return docs.map((doc) => this.mapToLLMRunResponse(doc));
    }

    async softDelete(tenantId: ObjectId, traceId: string): Promise<boolean> {
        return this.observabilityStorage.softDeleteObservabilityRun(tenantId, new ObjectId(traceId));
    }

    async softDeleteByConversation(tenantId: ObjectId, conversationId: string): Promise<number> {
        return this.observabilityStorage.softDeleteObservabilityRunsByConversation(tenantId, conversationId);
    }
}
