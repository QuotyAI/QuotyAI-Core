import { BaseCallbackHandler } from '@langchain/core/callbacks/base';
import type { Serialized } from '@langchain/core/load/serializable';
import type { BaseMessage } from '@langchain/core/messages';
import type { LLMResult } from '@langchain/core/outputs';
import type { ChatModelStreamEvent } from '@langchain/core/language_models/event';
import type { LangChainRunDoc } from '../../collections/observability.collections.js';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { injectable } from 'tsyringe';
import { ObservabilityStorage } from '../../storage/observability-storage.js';
import { LlmObservabilitySource } from '../../schemas/enums.schema.js';
import { LLMRunResponse, LangChainRunSchema } from '../../schemas/llm-observability.schema.js';
import type { Event } from '@langchain/protocol';
import { LangChainTracer } from '@langchain/core/tracers/tracer_langchain';
import { uuid7, type LangSmithTracingClientInterface } from 'langsmith';
import type { RunCreate, RunUpdate } from 'langsmith/schemas';
import type { CreateLangChainRunInput } from '../../collections/observability.collections.js';

const logger = getLogger(['llm-log-handler']);

// ── MongoDB LangSmith Client ───────────────────────────

class MongoDBLangSmithClient implements LangSmithTracingClientInterface {
    private readonly logger = getLogger('MongoDBLangSmithClient');

    constructor(
        private readonly observabilityStorage: ObservabilityStorage,
        private readonly businessContext?: LangChainRunDoc['businessContext'],
    ) {}

    async createRun(run: RunCreate): Promise<void> {
        try {
            const { child_runs, ...rest } = run;
            const doc: CreateLangChainRunInput = { ...rest, businessContext: this.businessContext };
            await this.observabilityStorage.insertLangChainRun(doc);
        } catch (err) {
            this.logger.error('Failed to create run {runId}: {error}', { runId: run.id, error: err });
        }
    }

    async updateRun(runId: string, run: RunUpdate): Promise<void> {
        try {
            await this.observabilityStorage.updateLangChainRun(runId, run);
        } catch (err) {
            this.logger.error('Failed to update run {runId}: {error}', { runId, error: err });
        }
    }
}

// ── Factory ─────────────────────────────────────────────

/**
 * Creates a `LangChainTracer` backed by MongoDB persistence.
 * The root run (parent_run_id absent) IS the trace session.
 */
export function createMongoDBLangChainTracer(
    traceId: string,
    observabilityStorage: ObservabilityStorage,
    businessContext?: LangChainRunDoc['businessContext'],
    metadata?: Record<string, unknown>,
    tags?: string[],
): LangChainTracer {
    const client = new MongoDBLangSmithClient(observabilityStorage, businessContext);
    return new LangChainTracer({
        client,
        projectName: 'default',
        metadata: { traceId, ...metadata },
        tags,
    });
}

// ── Observability Query Service ─────────────────────────

/**
 * Maps `LangChainRunDoc` to `LLMRunResponse` for the API.
 * LLM provider/model are derived from the run's `extra.metadata`.
 */
@injectable()
export class LangchainObservabilityService {
    constructor(private readonly observabilityStorage: ObservabilityStorage) {}

    private mapToLLMRunResponse(doc: LangChainRunDoc): LLMRunResponse {
        const extraMeta = (doc.extra as Record<string, unknown>)?.metadata as Record<string, unknown> ?? {};
        return {
            _id: doc._id!,
            runName: doc.name as string | undefined,
            tenantId: doc.businessContext?.tenantId!,
            businessEntityId: doc.businessContext?.businessEntityId!,
            agentType: doc.businessContext?.agentType,
            agentDescription: doc.businessContext?.agentDescription,
            traceId: doc.trace_id,
            metadata: {
                timestamp: doc.createdAt,
                version: '1.0',
                source: LlmObservabilitySource.LANGCHAIN,
                provider: extraMeta.ls_provider as string | undefined,
                model: extraMeta.ls_model_name as string | undefined,
                modelInfo: extraMeta.model_info as Record<string, unknown> | undefined,
                invocationParams: (doc.extra as Record<string, unknown>)?.invocation_params as Record<string, unknown> | undefined,
                extra: extraMeta,
                tags: doc.tags as string[] | undefined,
            },
            run: LangChainRunSchema.parse(doc),
            createdAt: doc.createdAt,
        };
    }

    /** Get a single run by trace ID (root run = the session). */
    async getById(traceId: string): Promise<LLMRunResponse | null> {
        const run = await this.observabilityStorage.findRootRunByTraceId(traceId);
        return run ? this.mapToLLMRunResponse(run) : null;
    }

    /** Get all runs in a trace. */
    async getByTraceId(traceId: string): Promise<LLMRunResponse[]> {
        const runs = await this.observabilityStorage.findRunsByTraceId(traceId);
        return runs.map((run) => this.mapToLLMRunResponse(run));
    }

    /** Get LLM runs for a message. */
    async getByMessageId(messageId: string): Promise<LLMRunResponse[]> {
        const runs = await this.observabilityStorage.findRunsByMessageId(messageId);
        return runs.map((run) => this.mapToLLMRunResponse(run));
    }

    /** Get root runs (sessions) for a business entity. */
    async getByBusinessEntity(
        tenantId: ObjectId,
        businessEntityId: ObjectId,
        options?: { limit?: number; before?: Date },
    ): Promise<LLMRunResponse[]> {
        const rootRuns = await this.observabilityStorage.findRootRunsByBusinessEntity(tenantId, businessEntityId, options);
        return rootRuns.map((run) => this.mapToLLMRunResponse(run));
    }
}

// ── LLM Log Callback Handler (frontend real-time events) ─

export interface DeepAgentLLMLogHandlerOptions {
  namespace: string[];
  seqRef: { current: number };
  fanOut: (event: Event) => Promise<void>;
  traceId?: string;
}

export class DeepAgentLLMLogHandler extends BaseCallbackHandler {
  name = 'DeepAgentLLMLogHandler';
  private readonly namespace: string[];
  private readonly seqRef: { current: number };
  private readonly fanOut: (event: Event) => Promise<void>;
  private readonly traceId?: string;
  private readonly startTimes = new Map<string, number>();

  constructor(opts: DeepAgentLLMLogHandlerOptions) {
    super();
    this.namespace = opts.namespace;
    this.seqRef = opts.seqRef;
    this.fanOut = opts.fanOut;
    this.traceId = opts.traceId;
  }

  private emit(method: string, data: Record<string, unknown>): void {
    const event: Event = {
      type: 'event',
      event_id: uuid7(),
      seq: ++this.seqRef.current,
      method,
      params: { namespace: this.namespace, timestamp: Date.now(), data },
    } as Event;
    this.fanOut(event).catch((err) => {
      logger.warn('[DeepAgentLLMLogHandler] Failed to fanOut event: {error}', { error: err });
    });
  }

  private emitLLMLog(eventType: string, payload: Record<string, unknown>): void {
    this.emit('custom', { name: 'llm-log', payload: { event: eventType, traceId: this.traceId, ...payload } });
  }

  private extractModelName(llm: Serialized): string | undefined {
    try {
      const id = llm?.id;
      if (Array.isArray(id) && id.length > 0) return id[id.length - 1];
      const kwargs = (llm as unknown as Record<string, unknown>)?.kwargs as Record<string, unknown> | undefined;
      return (kwargs?.['model_name'] ?? kwargs?.['model']) as string | undefined;
    } catch { return undefined; }
  }

  private extractMessageCount(messages: BaseMessage[][]): number {
    return messages.reduce((sum, batch) => sum + batch.length, 0);
  }

  private getDurationMs(runId: string): number | undefined {
    const start = this.startTimes.get(runId);
    if (start == null) return undefined;
    this.startTimes.delete(runId);
    return Date.now() - start;
  }

  async handleChatModelStart(llm: Serialized, messages: BaseMessage[][], runId: string, parentRunId?: string): Promise<void> {
    this.startTimes.set(runId, Date.now());
    this.emitLLMLog('llm-start', { runId, parentRunId, modelName: this.extractModelName(llm), messageCount: this.extractMessageCount(messages) });
  }

  async handleChatModelStreamEvent(event: ChatModelStreamEvent, runId: string, parentRunId?: string): Promise<void> {
    if (event.event === 'content-block-finish' && event.content.type === 'reasoning') {
      this.emitLLMLog('thinking-finish', { runId, parentRunId });
    } else if (event.event === 'message-finish') {
      this.emitLLMLog('message-finish', { runId, parentRunId });
    }
  }

  async handleLLMEnd(output: LLMResult, runId: string, parentRunId?: string): Promise<void> {
    const tokenUsage = output.llmOutput?.tokenUsage as { promptTokens?: number; completionTokens?: number; totalTokens?: number } | undefined;
    this.emitLLMLog('llm-end', {
      runId, parentRunId,
      tokenUsage: tokenUsage ? { promptTokens: tokenUsage.promptTokens, completionTokens: tokenUsage.completionTokens, totalTokens: tokenUsage.totalTokens } : undefined,
      durationMs: this.getDurationMs(runId),
    });
  }

  async handleLLMError(err: any, runId: string, parentRunId?: string): Promise<void> {
    this.emitLLMLog('llm-error', {
      runId, parentRunId,
      errorMessage: err instanceof Error ? err.message : String(err),
      errorType: err instanceof Error ? err.name : undefined,
      durationMs: this.getDurationMs(runId),
    });
  }
}
