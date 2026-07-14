import { BaseCallbackHandler } from '@langchain/core/callbacks/base';
import type { Serialized } from '@langchain/core/load/serializable';
import type { BaseMessage } from '@langchain/core/messages';
import type { LLMResult } from '@langchain/core/outputs';
import type { ChatModelStreamEvent } from '@langchain/core/language_models/event';
import { v4 as uuidv4 } from 'uuid';
import { getLogger } from '@logtape/logtape';
import type { Event } from '@langchain/protocol';

const logger = getLogger(['llm-log-handler']);

// ─── Types ────────────────────────────────────────────────────────────────────

export interface DeepAgentLLMLogHandlerOptions {
  /** Namespace path for the current agent/subagent (e.g. [] for root, ["task_123"] for subagent) */
  namespace: string[];
  /** Thread record's seq counter — incremented for each emitted event */
  seqRef: { current: number };
  /** The fanOut function from the protocol service */
  fanOut: (event: Event) => Promise<void>;
  /** LangChain trace ID (root run ID) for linking to trace detail modal */
  traceId?: string;
}

// ─── Handler ──────────────────────────────────────────────────────────────────

export class DeepAgentLLMLogHandler extends BaseCallbackHandler {
  name = 'DeepAgentLLMLogHandler';

  private readonly namespace: string[];
  private readonly seqRef: { current: number };
  private readonly fanOut: (event: Event) => Promise<void>;
  private readonly traceId?: string;

  /** Tracks start time per runId for duration calculation */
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
      event_id: uuidv4(),
      seq: ++this.seqRef.current,
      method,
      params: {
        namespace: this.namespace,
        timestamp: Date.now(),
        data,
      },
    } as Event;
    this.fanOut(event).catch((err) => {
      logger.warn('[DeepAgentLLMLogHandler] Failed to fanOut event: {error}', { error: err });
    });
  }

  private emitLLMLog(eventType: string, payload: Record<string, unknown>): void {
    this.emit('custom', {
      name: 'llm-log',
      payload: {
        event: eventType,
        traceId: this.traceId,
        ...payload,
      },
    });
  }

  private extractModelName(llm: Serialized): string | undefined {
    try {
      const id = llm?.id;
      if (Array.isArray(id) && id.length > 0) return id[id.length - 1];
      const llmObj = llm as unknown as Record<string, unknown>;
      const kwargs = llmObj?.kwargs as Record<string, unknown> | undefined;
      return (kwargs?.['model_name'] ?? kwargs?.['model']) as string | undefined;
    } catch {
      return undefined;
    }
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

  // ── Chat Model Start ───────────────────────────────────────────────────────

  async handleChatModelStart(
    llm: Serialized,
    messages: BaseMessage[][],
    runId: string,
    parentRunId?: string,
  ): Promise<void> {
    this.startTimes.set(runId, Date.now());
    this.emitLLMLog('llm-start', {
      runId,
      parentRunId,
      modelName: this.extractModelName(llm),
      messageCount: this.extractMessageCount(messages),
    });
  }

  // ── Chat Model Stream Event (thinking + text deltas) ───────────────────────

  async handleChatModelStreamEvent(
    event: ChatModelStreamEvent,
    runId: string,
    parentRunId?: string,
    tags?: string[],
  ): Promise<void> {
    switch (event.event) {
      case 'content-block-finish': {
        if (event.content.type === 'reasoning') {
          this.emitLLMLog('thinking-finish', { runId, parentRunId });
        }
        break;
      }
      case 'message-finish': {
        this.emitLLMLog('message-finish', { runId, parentRunId });
        break;
      }
    }
  }

  // ── LLM End ────────────────────────────────────────────────────────────────

  async handleLLMEnd(output: LLMResult, runId: string, parentRunId?: string): Promise<void> {
    const tokenUsage = output.llmOutput?.tokenUsage as
      | { promptTokens?: number; completionTokens?: number; totalTokens?: number }
      | undefined;

    this.emitLLMLog('llm-end', {
      runId,
      parentRunId,
      tokenUsage: tokenUsage
        ? {
            promptTokens: tokenUsage.promptTokens,
            completionTokens: tokenUsage.completionTokens,
            totalTokens: tokenUsage.totalTokens,
          }
        : undefined,
      durationMs: this.getDurationMs(runId),
    });
  }

  // ── LLM Error ──────────────────────────────────────────────────────────────

  async handleLLMError(err: any, runId: string, parentRunId?: string): Promise<void> {
    this.emitLLMLog('llm-error', {
      runId,
      parentRunId,
      errorMessage: err instanceof Error ? err.message : String(err),
      errorType: err instanceof Error ? err.name : undefined,
      durationMs: this.getDurationMs(runId),
    });
  }
}
