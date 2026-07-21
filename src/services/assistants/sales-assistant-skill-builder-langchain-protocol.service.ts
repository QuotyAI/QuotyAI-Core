/**
 * Sales Assistant Skill Builder — LangChain Protocol + Thread Lifecycle + Agent Invocation
 *
 * Single service that owns:
 * - Agent Streaming Protocol (WebSocket, command dispatch, event fan-out)
 * - Thread lifecycle (CRUD, metadata, state)
 * - Agent invocation (stream, invoke, resume)
 * - Direct codebase writes via BusinessCodeBaseStorageService (each write forks the generation)
 *
 * Skill loading lives in SkillsService.
 * Promotion & rollback primitives live in BusinessCodeBaseStorageService.
 */
import { injectable } from 'tsyringe';
import { Command, type StreamMode } from '@langchain/langgraph';
import { MongoDBSaver, MongoDBStore } from '@langchain/langgraph-checkpoint-mongodb';
import { ObjectId, UUID, type Collection } from 'mongodb';
import { getLogger } from '@logtape/logtape';
import { v4 as uuidv4 } from 'uuid';
import { convertToProtocolEvent, inferChannel, isPrefixMatch } from '@langchain/langgraph/stream';
import type { Command as LangchainCommand, Event, CommandResponse, ErrorResponse, RunStartParams } from '@langchain/protocol';
import { QuotyAIMongoDb } from '../../config/database.config.js';
import { SalesAssistantSkillBuilderSkillFileBackend } from '../../ai-agents/sales-assistant-skill-builder/sales-assistant-skill-builder-skill-file-backend.js';
import { buildSalesAssistantSkillBuilderDeepAgent } from '../../ai-agents/sales-assistant-skill-builder/sales-assistant-skill-builder-deep-agent.js';
import { SalesAssistantSkillBuilderIntentClassifier } from '../../ai-agents/sales-assistant-skill-builder/sales-assistant-skill-builder-intent-classifier.js';
import { DeepAgentRunMode, LLMAgentId, LLMProcessType, SalesAssistantSkillBuilderIntentClassification, BusinessCodeBaseEnvironmentName } from '../../schemas/enums.schema.js';
import type { LangchainInitModelConfigDoc } from '../../collections/byok.collections.js';
import type { SimulationStep } from './simulations/types.js';
import type { BusinessEntityDoc } from '../../collections/businesses.collections.js';
import { BusinessCodeBaseStorageService } from '../../storage/codebase/business-code-base-ide.service.js';
import { LlmConfigService } from '../llm-config.service.js';
import { BusinessStorage } from '../../storage/businesses/business-storage.js';
import { LangchainObservabilityService } from '../observability/langchain-observability.service.js';
import { formatClassifiedError } from './error-classifier.js';
import type { InterruptPayload, GetThreadStateResult } from '../../schemas/assistants/langchain-agent-protocol.schema.js';
import { DeepAgentLLMLogHandler } from './llm-log-callback.handler.js';
import type { CodeGenerationServices } from '../../ai-agents/sales-assistant-skill-builder/sales-assistant-skill-builder-deep-agent.js';
import { SkillMetadataService } from '../../storage/codebase/skill-metadata.service.js';
import { AiOfferingsJsonSchemaGenerationAgentService } from '../../ai-agents/sales-assistant-skill-builder/subagent-tools/offerings/ai-offerings-json-schema-generation.agent.js';
import { AiOrderJsonSchemaGenerationAgentService } from '../../ai-agents/sales-assistant-skill-builder/subagent-tools/orders/ai-order-json-schema-generation.agent.js';
import { AiOrderParameterValidationGenerationAgentService } from '../../ai-agents/sales-assistant-skill-builder/subagent-tools/orders/ai-order-validation-function-generation.agent.js';
import { AiPricingFormulaGenerationAgentService } from '../../ai-agents/sales-assistant-skill-builder/subagent-tools/functions/ai-pricing-formula-generation.agent.js';
import { AiSchedulingTransformationFunctionGenerationAgentService } from '../../ai-agents/sales-assistant-skill-builder/subagent-tools/functions/ai-scheduling-transformation-function-generation.agent.js';
import { AiConditionalPromptGenerationAgentService } from '../../ai-agents/sales-assistant-skill-builder/subagent-tools/instructions/ai-conditional-prompt-generation.agent.js';
import { AiDeterministicCallbackGenerationAgentService } from '../../ai-agents/sales-assistant-skill-builder/subagent-tools/instructions/ai-deterministic-callback-generation.agent.js';
import { AiDeterministicRouterGenerationAgentService } from '../../ai-agents/sales-assistant-skill-builder/subagent-tools/instructions/ai-deterministic-router-generation.agent.js';
import { AiInstructionToolFunctionGenerationAgentService } from '../../ai-agents/sales-assistant-skill-builder/subagent-tools/instructions/ai-instruction-tool-function-generation.agent.js';
import { humanizeToolProgress } from '../../ai-agents/sales-assistant-skill-builder/utils/subagent-progress.js';
import { SKILL_CODE_GENERATOR_NAME } from '../../ai-agents/sales-assistant-skill-builder/subagents/skill-code-generator.js';

const MAX_QUEUED_EVENTS = 1000;
const AGENT_INVOCATION_TIMEOUT_MS = 5 * 60 * 1000;
const AGENT_RECURSION_LIMIT = 50;
const HEALTHCHECK_TIMEOUT_MS = 5_000;

const logger = getLogger(['langchain-protocol-service']);

// ─── Exported Types ───────────────────────────────────────────────────────────

export interface SalesAssistantSkillBuilderDeepAgentThreadConfig {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  businessEntity: BusinessEntityDoc;
  llmConfig: LangchainInitModelConfigDoc;
  mode?: DeepAgentRunMode;
  supportedLanguageCodes?: string[];
  defaultTargetLanguage?: string;
  stagingAreaId?: ObjectId;
}

export interface EditedAction {
  name: string;
  args: Record<string, unknown>;
}

export interface SalesAssistantSkillBuilderInterruptAction {
  name: string;
  args: Record<string, unknown>;
  allowedDecisions: readonly string[];
}

export interface SalesAssistantSkillBuilderInterrupt {
  actionRequests: SalesAssistantSkillBuilderInterruptAction[];
  reviewConfigs: Array<{ actionName: string; allowedSalesAssistantSkillBuilderDecisions: readonly string[] }>;
}

export type SalesAssistantSkillBuilderDecision =
  | { type: 'approve' }
  | { type: 'reject'; message?: string }
  | { type: 'edit'; editedAction: EditedAction }
  | { type: 'respond'; message: string };

// ─── Named Core Types (replacing anonymous types) ─────────────────────────────

export interface StreamChunk {
  namespace: string[];
  mode: StreamMode;
  payload: unknown;
}

export type StreamTuple = [string[], StreamMode, unknown];

export interface ThreadTurnItem {
  checkpointId: string;
  turnIndex: number;
  prompt?: string;
  message?: string;
  llmRunId?: string;
  createdAt: string;
}

export interface ThreadListItem {
  threadId: string;
  turnCount?: number;
  name?: string;
  firstMessageAt?: string;
  lastMessageAt?: string;
}

export interface ThreadHistoryItem {
  values: Record<string, unknown>;
  checkpoint: {
    id: string;
    thread_id: string;
    checkpoint_ns: string;
    checkpoint_id?: string;
    parent_config?: { configurable: { thread_id: string; checkpoint_id?: string } };
  };
  metadata: Record<string, unknown>;
}

// Re-export GetThreadStateResult from schema for barrel consumers
export type { GetThreadStateResult } from '../../schemas/assistants/langchain-agent-protocol.schema.js';

export interface ThreadStatus {
  exists: boolean;
  hasActiveRun: boolean;
  isPaused: boolean;
}

export type BackendConfig = {
  environmentName?: BusinessCodeBaseEnvironmentName;
};

export interface ExtractedUserMessage {
  content: string;
  id?: string;
}

export interface InterruptResponseEntry {
  interrupt_id: string;
  response: unknown;
}

// ─── Internal Protocol Types ──────────────────────────────────────────────────

interface ThreadRecord {
  threadId: string;
  seq: number;
  queuedEvents: Event[];
  eventSinks: Map<string, EventSinkEntry>;
  abortController?: AbortController;
  currentRunId?: string;
  /** LangChain trace ID (root run ID) for the active run — used to stamp
   *  every fanned-out event so the frontend can correlate it to its trace. */
  traceId?: string;
  /** Remaining simulation steps when paused at an interrupt. */
  pendingSimulationSteps?: SimulationStep[];
  /** Interrupt id the simulation is paused on. */
  simulationInterruptId?: string;
  /** Timestamp when the thread was paused via /pause endpoint. */
  pausedAt?: { timestamp: number };
}

export interface EventSinkEntry {
  id: string;
  filter: EventSinkFilter;
  send: (event: Event) => Promise<void> | void;
  pendingReplay?: boolean;
}

export interface EventSinkFilter {
  channels: Set<string>;
  namespaces?: string[][];
  depth?: number;
  since?: number;
}

export interface ProtocolContext {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  simulationSteps?: SimulationStep[];
  modeOverride?: 'query' | 'edit';
  environmentName?: BusinessCodeBaseEnvironmentName;
  approvalMode?: 'auto' | 'approval-required';
}

// ─── Service ──────────────────────────────────────────────────────────────────

@injectable()
export class SalesAssistantSkillBuilderLangChainProtocolService {
  private readonly threads = new Map<string, ThreadRecord>();

  private _checkpointer?: MongoDBSaver;
  private _store?: MongoDBStore;

  private get checkpointer(): MongoDBSaver {
    return this._checkpointer ??= new MongoDBSaver({ client: this.db.client as any, dbName: this.db.databaseName, enableTimestamps: true });
  }

  private get store(): MongoDBStore {
    return this._store ??= new MongoDBStore({ client: this.db.client as any, dbName: this.db.databaseName, enableTimestamps: true });
  }

  constructor(
    private readonly db: QuotyAIMongoDb,
    private readonly codeBaseStorage: BusinessCodeBaseStorageService,
    private readonly llmConfigService: LlmConfigService,
    private readonly businessStorage: BusinessStorage,
    private readonly langchainObservabilityService: LangchainObservabilityService,
    private readonly intentClassifier: SalesAssistantSkillBuilderIntentClassifier,
    private readonly offeringsSchemaService: AiOfferingsJsonSchemaGenerationAgentService,
    private readonly orderSchemaService: AiOrderJsonSchemaGenerationAgentService,
    private readonly pricingFormulaService: AiPricingFormulaGenerationAgentService,
    private readonly schedulingFunctionService: AiSchedulingTransformationFunctionGenerationAgentService,
    private readonly validationFunctionService: AiOrderParameterValidationGenerationAgentService,
    private readonly routerFunctionService: AiDeterministicRouterGenerationAgentService,
    private readonly callbackFunctionService: AiDeterministicCallbackGenerationAgentService,
    private readonly conditionFunctionService: AiConditionalPromptGenerationAgentService,
    private readonly instructionToolService: AiInstructionToolFunctionGenerationAgentService,
    private readonly skillMetadataService: SkillMetadataService,
  ) {}

  // ════════════════════════════════════════════════════════════════════════════
  // Thread Lifecycle
  // ════════════════════════════════════════════════════════════════════════════

  private async healthcheck(): Promise<void> {
    try {
      await this.db.command({ ping: 1 }, { timeoutMS: HEALTHCHECK_TIMEOUT_MS });
    } catch (err) {
      throw new Error(`MongoDB healthcheck failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async updateThreadMetadata(threadId: string, message: string, isNew: boolean, ctx?: { tenantId: ObjectId; businessEntityId: ObjectId }): Promise<void> {
    const metaCol = this.db.collection('thread_metadata');
    const now = new Date();
    const name = message.length > 100 ? message.substring(0, 100) + '…' : message;
    if (isNew) {
      const set: Record<string, unknown> = { threadId, name, firstMessageAt: now, lastMessageAt: now };
      if (ctx) { set.tenantId = ctx.tenantId; set.businessEntityId = ctx.businessEntityId; }
      await metaCol.updateOne({ threadId }, { $set: set }, { upsert: true });
    } else {
      const set: Record<string, unknown> = { lastMessageAt: now };
      if (ctx) { set.tenantId = ctx.tenantId; set.businessEntityId = ctx.businessEntityId; }
      await metaCol.updateOne({ threadId }, { $set: set }, { upsert: true });
    }
  }

  async getThreadState(threadId: string): Promise<GetThreadStateResult> {
    const tuple = await this.checkpointer.getTuple({ configurable: { thread_id: threadId } });
    if (!tuple) throw new Error(`No state found for thread ${threadId}`);
    const channelValues = (tuple.checkpoint.channel_values ?? {}) as Record<string, unknown>;
    const interruptRaw = channelValues['__interrupt__'];
    const interrupt = Array.isArray(interruptRaw) && interruptRaw.length > 0
      ? (interruptRaw[0] as any)?.value as InterruptPayload | undefined
      : undefined;
    return {
      values: channelValues,
      checkpoint: {
        id: tuple.checkpoint.id,
        parentId: tuple.parentConfig?.configurable?.checkpoint_id as string | undefined,
        step: tuple.metadata?.step as number | undefined,
        source: tuple.metadata?.source as string | undefined,
      },
      interrupt,
    };
  }

  async listThreads(limit = 50, skip = 0): Promise<ThreadListItem[]> {
    try {
      const checkpointsCol = this.db.collection('checkpoints') as Collection<any>;
      const metaCol = this.db.collection('thread_metadata');
      const results = await checkpointsCol.aggregate([{ $group: { _id: '$thread_id', turnCount: { $sum: 1 } } }, { $sort: { _id: -1 } }, { $skip: skip }, { $limit: limit }]).toArray();
      const threadIds = results.map((r: any) => r._id);
      const metadataDocs = await metaCol.find({ threadId: { $in: threadIds } }).toArray();
      const metaMap = new Map(metadataDocs.map((m: any) => [m.threadId, m]));
      return results.map((r: any) => ({ threadId: r._id, turnCount: r.turnCount, name: metaMap.get(r._id)?.name, firstMessageAt: metaMap.get(r._id)?.firstMessageAt?.toISOString(), lastMessageAt: metaMap.get(r._id)?.lastMessageAt?.toISOString() }));
    } catch (err) {
      logger.error('Failed to list threads: {error}', { error: err });
      return [];
    }
  }

  async listThreadsByBusinessEntity(tenantId: ObjectId, businessEntityId: ObjectId, limit = 50, skip = 0): Promise<ThreadListItem[]> {
    try {
      const metaCol = this.db.collection('thread_metadata');
      const results = await metaCol
        .find({ tenantId, businessEntityId })
        .sort({ lastMessageAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray();
      return results.map((m: any) => ({
        threadId: m.threadId,
        name: m.name,
        firstMessageAt: m.firstMessageAt?.toISOString(),
        lastMessageAt: m.lastMessageAt?.toISOString(),
      }));
    } catch (err) {
      logger.error('Failed to list threads for business entity {businessEntityId}: {error}', {
        businessEntityId: businessEntityId.toString(),
        error: err,
      });
      return [];
    }
  }

  async getThreadTurns(threadId: string): Promise<ThreadTurnItem[]> {
    try {
      const checkpoints: Array<{ checkpoint: any; metadata?: any; config: any }> = [];
      for await (const tuple of this.checkpointer.list({ configurable: { thread_id: threadId } })) checkpoints.push(tuple);
      checkpoints.sort((a, b) => (a.config.configurable?.checkpoint_id ?? '').localeCompare(b.config.configurable?.checkpoint_id ?? ''));
      const turns: ThreadTurnItem[] = [];
      let prevMsgCount = 0;
      for (let i = 0; i < checkpoints.length; i++) {
        const { checkpoint, metadata } = checkpoints[i];
        const messages: any[] = checkpoint.channel_values?.messages ?? [];
        const newMessages = messages.slice(prevMsgCount);
        prevMsgCount = messages.length;
        const userMsg = newMessages.find((m: any) => m._getType?.() === 'human' || m?.type === 'human');
        const aiMsg = newMessages.find((m: any) => m._getType?.() === 'ai' || m?.type === 'ai');
        if (!userMsg && !aiMsg) continue;
        const extractText = (c: any): string | undefined => typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n') || undefined : c != null ? String(c) : undefined;
        turns.push({ checkpointId: checkpoint.id, turnIndex: i, prompt: extractText(userMsg?.content), message: extractText(aiMsg?.content), llmRunId: metadata?.llmRunId ?? checkpoint.metadata?.llmRunId, createdAt: metadata?.ts ?? checkpoint.ts ?? new Date().toISOString() });
      }
      return turns;
    } catch (err) {
      logger.error('Failed to get thread turns for {threadId}: {error}', { threadId, error: err });
      return [];
    }
  }

  async getThreadHistory(threadId: string, options?: { limit?: number; before?: string }): Promise<ThreadHistoryItem[]> {
    try {
      const listConfig: Record<string, unknown> = { configurable: { thread_id: threadId } };
      const checkpoints: Array<{ checkpoint: any; metadata?: any; config: any }> = [];
      for await (const tuple of this.checkpointer.list(listConfig)) {
        checkpoints.push(tuple);
      }
      checkpoints.sort((a, b) => (b.config.configurable?.checkpoint_id ?? '').localeCompare(a.config.configurable?.checkpoint_id ?? ''));
      const limit = options?.limit ?? 10;
      const sliced = checkpoints.slice(0, limit);
      return sliced.map(({ checkpoint, metadata, config }) => ({
        values: (checkpoint.channel_values ?? {}) as Record<string, unknown>,
        checkpoint: {
          id: checkpoint.id,
          thread_id: threadId,
          checkpoint_ns: checkpoint.checkpoint_ns ?? '',
          checkpoint_id: config.configurable?.checkpoint_id,
          parent_config: config.configurable?.checkpoint_id ? {
            configurable: { thread_id: threadId, checkpoint_id: config.configurable?.checkpoint_id },
          } : undefined,
        },
        metadata: metadata ?? {},
      }));
    } catch (err) {
      logger.error('Failed to get thread history for {threadId}: {error}', { threadId, error: err });
      return [];
    }
  }

  async deleteThread(threadId: string, tenantId: ObjectId, businessEntityId: ObjectId): Promise<void> {
    try {
      await this.checkpointer.deleteThread(threadId);
      await this.db.collection('thread_metadata').deleteOne({ threadId, tenantId, businessEntityId });
      this.threads.delete(threadId);
    } catch (err) {
      logger.error('Failed to delete thread {threadId}: {error}', { threadId, error: err });
      throw new Error(`Failed to delete thread ${threadId}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async pauseThread(threadId: string, tenantId: ObjectId, businessEntityId: ObjectId): Promise<void> {
    // Verify thread belongs to the business entity
    const metaCol = this.db.collection('thread_metadata');
    const meta = await metaCol.findOne({ threadId, tenantId, businessEntityId });
    if (!meta) {
      logger.warn('[pauseThread] Thread {threadId} not found for tenant {tenantId} / business {businessEntityId}', { threadId, tenantId: tenantId.toString(), businessEntityId: businessEntityId.toString() });
      throw new Error(`Thread not found: ${threadId}`);
    }

    const record = this.threads.get(threadId);
    if (!record) {
      logger.warn('[pauseThread] Thread not found: {threadId}', { threadId });
      throw new Error(`Thread not found: ${threadId}`);
    }
    if (!record.currentRunId) {
      logger.warn('[pauseThread] Thread {threadId} has no active run to pause', { threadId });
      return;
    }
    logger.info('[pauseThread] Pausing thread {threadId}, runId={runId}', { threadId, runId: record.currentRunId });
    record.abortController?.abort();
    record.currentRunId = undefined;
    record.abortController = undefined;
    record.pausedAt = { timestamp: Date.now() };
    await this.fanOut(record, {
      type: 'event', event_id: uuidv4(), seq: ++record.seq,
      method: 'lifecycle',
      params: { namespace: [], timestamp: Date.now(), data: { event: 'interrupted' as const, error: 'Thread paused by user' } },
    });
    logger.info('[pauseThread] Thread {threadId} paused', { threadId });
  }

  /**
   * Check if a thread is alive in the in-memory thread map.
   * Falls back to MongoDB thread_metadata if not in memory.
   * Used by the frontend healthcheck endpoint.
   */
  async getThreadStatus(threadId: string, tenantId: ObjectId, businessEntityId: ObjectId): Promise<ThreadStatus> {
    const record = this.threads.get(threadId);
    if (record) {
      return {
        exists: true,
        hasActiveRun: !!record.currentRunId,
        isPaused: !!record.pausedAt,
      };
    }
    // Check MongoDB for persisted thread
    try {
      const metaCol = this.db.collection('thread_metadata');
      const meta = await metaCol.findOne({ threadId, tenantId, businessEntityId });
      return {
        exists: !!meta,
        hasActiveRun: false,
        isPaused: false,
      };
    } catch {
      return { exists: false, hasActiveRun: false, isPaused: false };
    }
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Agent Config Helpers
  // ════════════════════════════════════════════════════════════════════════════

  private buildAgentConfig(
    threadId: string,
    llmRunId: string,
    additionalMetadata?: Record<string, unknown>,
    externalSignal?: AbortSignal,
    callbacks?: any[],
    runId?: string,
  ) {
    const timeoutSignal = AbortSignal.timeout(AGENT_INVOCATION_TIMEOUT_MS);
    const signal = externalSignal ? AbortSignal.any([timeoutSignal, externalSignal]) : timeoutSignal;
    return {
      configurable: { thread_id: threadId },
      metadata: { llmRunId, ...additionalMetadata },
      signal,
      recursionLimit: AGENT_RECURSION_LIMIT,
      callbacks: callbacks ?? [],
      runId,
    };
  }

  /**
   * Create a trace session (business correlation) and a decoupled tracer.
   * Returns the trace session and tracer for use in agent invocation.
   */
  private async createTraceSessionAndTracer(
    config: SalesAssistantSkillBuilderDeepAgentThreadConfig,
    intentMode: string,
    threadId?: string,
    additionalContext?: Record<string, unknown>,
  ) {
    const traceId = this.langchainObservabilityService.generateRunId();
    const session = await this.langchainObservabilityService.createTraceSession({
      tenantId: config.tenantId,
      businessEntityId: config.businessEntityId,
      agentType: 'skills-builder',
      rootRunId: traceId,
      traceId,
      llmProvider: config.llmConfig.provider,
      llmModel: config.llmConfig.model,
      llmBaseUrl: config.llmConfig.baseUrl,
      llmSelectionStrategy: config.llmConfig.selectionStrategy,
      llmModelConfigCount: config.llmConfig.modelConfigs?.length,
      llmModelConfigId: config.llmConfig._modelConfigId,
      llmOverrideId: config.llmConfig._llmOverrideId,
      threadId,
      assistantBuildId: additionalContext?.assistantBuildId as ObjectId | undefined,
      assistantPipelineRunId: additionalContext?.assistantPipelineRunId as ObjectId | undefined,
    });
    const tracer = this.langchainObservabilityService.createDecoupledTracer(traceId);
    return { session, tracer, traceId };
  }

  private async buildAgent(
    config: SalesAssistantSkillBuilderDeepAgentThreadConfig,
    mode: DeepAgentRunMode,
    backendConfig: BackendConfig,
  ) {
    const backend = new SalesAssistantSkillBuilderSkillFileBackend(
      config.businessEntityId, config.tenantId,
      this.codeBaseStorage,
      backendConfig.environmentName ?? BusinessCodeBaseEnvironmentName.LIVE,
    );
    await backend.initialize();

    const codeGenServices: CodeGenerationServices = {
      offeringsSchema: this.offeringsSchemaService,
      orderSchema: this.orderSchemaService,
      pricingFormula: this.pricingFormulaService,
      schedulingFunction: this.schedulingFunctionService,
      validationFunction: this.validationFunctionService,
      routerFunction: this.routerFunctionService,
      callbackFunction: this.callbackFunctionService,
      conditionFunction: this.conditionFunctionService,
      instructionTool: this.instructionToolService,
    };

    const stagingAreaId = config.stagingAreaId ?? new ObjectId();

    const commitChanges = async (message: string) => {
      await this.codeBaseStorage.sealStagingAreaIntoGeneration(
        stagingAreaId,
        message,
        'skill-builder-agent',
        { passed: true, errors: [] },
      );
    };

    const agent = await buildSalesAssistantSkillBuilderDeepAgent({
      llmConfig: config.llmConfig, backend, checkpointer: this.checkpointer, store: this.store,
      mode,
      supportedLanguageCodes: config.supportedLanguageCodes ?? ['en'],
      defaultTargetLanguage: config.defaultTargetLanguage ?? 'en',
      tenantId: config.tenantId, businessEntityId: config.businessEntityId, businessEntity: config.businessEntity,
      codeGenServices,
      skillMetadata: this.skillMetadataService,
      stagingAreaId,
      commitChanges,
    });

    return agent;
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Streaming Entry Points
  // ════════════════════════════════════════════════════════════════════════════

  async streamInvoke(
    config: SalesAssistantSkillBuilderDeepAgentThreadConfig,
    message: string,
    threadId?: string,
    signal?: AbortSignal,
    messageId?: string,
    record?: ThreadRecord,
    modeOverride?: 'query' | 'edit',
    environmentName?: BusinessCodeBaseEnvironmentName,
    approvalMode?: 'auto' | 'approval-required',
  ): Promise<AsyncIterable<StreamChunk>> {
    const resolvedThreadId = threadId ?? new UUID().toString();
    const metaCol = this.db.collection('thread_metadata');
    const existingMeta = await metaCol.findOne({ threadId: resolvedThreadId });
    const isNewThread = !existingMeta;
    await this.updateThreadMetadata(resolvedThreadId, message, isNewThread, { tenantId: config.tenantId, businessEntityId: config.businessEntityId });
    await this.healthcheck();

    // If mode is explicitly overridden, skip intent classification
    if (modeOverride === 'edit') {
      logger.info('Mode override: edit', { threadId: resolvedThreadId, approvalMode });
      return this.runAgentStream({ config, message, threadId: resolvedThreadId, signal, messageId, record, intentMode: 'update', agentMode: approvalMode === 'auto' ? DeepAgentRunMode.AUTO : DeepAgentRunMode.APPROVAL_REQUIRED, environmentName: BusinessCodeBaseEnvironmentName.NEXT });
    }
    if (modeOverride === 'query') {
      logger.info('Mode override: query', { threadId: resolvedThreadId, environmentName });
      return this.runAgentStream({ config, message, threadId: resolvedThreadId, signal, messageId, record, intentMode: 'query', agentMode: config.mode ?? DeepAgentRunMode.AUTO, environmentName });
    }

    let intent: SalesAssistantSkillBuilderIntentClassification;
    try {
      intent = await this.intentClassifier.classify(config.llmConfig, message);
      logger.info('Intent classified', { threadId: resolvedThreadId, mode: intent.mode, pattern: intent.pattern, confidence: intent.confidence });
    } catch (err) {
      const errorMessage = `Intent classification failed: ${err instanceof Error ? err.message : String(err)}`;
      logger.error(errorMessage, { threadId: resolvedThreadId, businessEntityId: config.businessEntityId.toString(), llmModel: config.llmConfig.model, llmProvider: config.llmConfig.provider, error: err });
      throw new Error(errorMessage);
    }

    if (intent.mode === 'update') {
      return this.runAgentStream({ config, message, threadId: resolvedThreadId, signal, messageId, record, intentMode: 'update', agentMode: approvalMode === 'auto' ? DeepAgentRunMode.AUTO : DeepAgentRunMode.APPROVAL_REQUIRED, environmentName: BusinessCodeBaseEnvironmentName.NEXT });
    }
    return this.runAgentStream({ config, message, threadId: resolvedThreadId, signal, messageId, record, intentMode: 'query', agentMode: config.mode ?? DeepAgentRunMode.AUTO });
  }

  private buildRunCallbacks(
    record: ThreadRecord | undefined,
    tracer: any,
    session: { _id: { toString(): string } },
    traceId: string,
  ): any[] {
    const callbacks: any[] = [tracer];
    if (record) {
      record.traceId = traceId;
      callbacks.push(new DeepAgentLLMLogHandler({
        namespace: [],
        seqRef: { get current() { return record.seq; }, set current(v: number) { record.seq = v; } },
        fanOut: (event) => this.fanOut(record, event),
        traceId,
      }));
    }
    return callbacks;
  }

  /**
   * Unified streaming entry point for both query and edit runs.
   * The only behavioral difference between the two modes is the deep-agent
   * run mode, the code-base environment, and the observability intent label.
   */
  private async *runAgentStream(opts: {
    config: SalesAssistantSkillBuilderDeepAgentThreadConfig;
    message: string;
    threadId: string;
    signal?: AbortSignal;
    messageId?: string;
    record?: ThreadRecord;
    intentMode: 'query' | 'update';
    agentMode: DeepAgentRunMode;
    environmentName?: BusinessCodeBaseEnvironmentName;
  }): AsyncIterable<StreamChunk> {
    const { config, message, threadId, signal, messageId, record, intentMode, agentMode, environmentName } = opts;
    const agent = await this.buildAgent(config, agentMode, { environmentName });

    const { session, tracer, traceId } = await this.createTraceSessionAndTracer(config, intentMode, threadId);
    const callbacks = this.buildRunCallbacks(record, tracer, session, traceId);
    const agentConfig = this.buildAgentConfig(threadId, session._id.toString(), {
      intentMode,
      tenantId: config.tenantId.toString(),
      businessEntityId: config.businessEntityId.toString(),
    }, signal, callbacks, traceId);

    try {
      const agentStream = await agent.stream(
        { messages: [{ role: 'user', content: message, ...(messageId ? { id: messageId } : {}) }] },
        { ...agentConfig, streamMode: ['values', 'updates', 'messages', 'tools', 'custom', 'tasks'], subgraphs: true },
      );

      for await (const [namespace, mode, payload] of agentStream) {
        yield { namespace: namespace as string[], mode: mode as StreamMode, payload: payload as unknown };
      }

      await this.langchainObservabilityService.updateTraceSession(traceId, { status: 'completed', endTime: Date.now() });
    } catch (err) {
      await this.langchainObservabilityService.updateTraceSession(traceId, { status: 'failed', endTime: Date.now() });
      throw err;
    }
  }

  async streamResume(
    config: SalesAssistantSkillBuilderDeepAgentThreadConfig,
    threadId: string,
    decisions: SalesAssistantSkillBuilderDecision[],
    signal?: AbortSignal,
    record?: ThreadRecord,
  ): Promise<AsyncIterable<StreamChunk>> {
    await this.healthcheck();

    const agent = await this.buildAgent(config, config.mode ?? DeepAgentRunMode.AUTO, {});

    const timeoutSignal = AbortSignal.timeout(AGENT_INVOCATION_TIMEOUT_MS);
    const combinedSignal = signal ? AbortSignal.any([timeoutSignal, signal]) : timeoutSignal;

    const { session, tracer, traceId } = await this.createTraceSessionAndTracer(config, 'resume', threadId);
    const callbacks: any[] = [tracer];
    if (record) {
      record.traceId = traceId;
      callbacks.push(new DeepAgentLLMLogHandler({
        namespace: [],
        seqRef: { get current() { return record.seq; }, set current(v: number) { record.seq = v; } },
        fanOut: (event) => this.fanOut(record, event),
        traceId,
      }));
    }

    const agentConfig = this.buildAgentConfig(threadId, session._id.toString(), {
      intentMode: 'resume',
      tenantId: config.tenantId.toString(), businessEntityId: config.businessEntityId.toString(),
    }, combinedSignal, callbacks, traceId);

    const rawStream = await agent.stream(
      new Command({ resume: { decisions } }) as any,
      { ...agentConfig, streamMode: ['values', 'updates', 'messages', 'tools', 'custom', 'tasks'], subgraphs: true },
    ) as AsyncIterable<StreamTuple>;

    // Note: we don't update trace session status for resume streams
    // because the stream may be long-lived and the caller manages lifecycle
    return this.tuplesToObjects(rawStream);
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Agent Streaming Protocol (WebSocket / Command Dispatch)
  // ════════════════════════════════════════════════════════════════════════════

  ensureThread(threadId: string): ThreadRecord {
    let record = this.threads.get(threadId);
    if (!record) {
      record = { threadId, seq: 0, queuedEvents: [], eventSinks: new Map() };
      this.threads.set(threadId, record);
    }
    return record;
  }

  async attachFilteredEventSink(threadId: string, entry: EventSinkEntry): Promise<void> {
    const record = this.ensureThread(threadId);
    logger.info('[attachFilteredEventSink] thread={threadId} sinks={totalSinks} queued={queued} channels={channels}', {
      threadId,
      totalSinks: record.eventSinks.size + 1,
      queued: record.queuedEvents.length,
      channels: [...entry.filter.channels].join(','),
    });
    entry.pendingReplay = true;
    record.eventSinks.set(entry.id, entry);
    const filter = entry.filter;
    const startIndex = filter.since ?? 0;
    let replayed = 0;
    for (let i = startIndex; i < record.queuedEvents.length; i++) {
      if (matchesSinkFilter(filter, record.queuedEvents[i])) {
        await entry.send(record.queuedEvents[i]);
        replayed++;
      }
    }
    logger.info('[attachFilteredEventSink] thread={threadId} replayed={replayed} events from queue', { threadId, replayed });
    entry.pendingReplay = false;
  }

  detachEventSink(threadId: string, sinkId: string): void {
    const record = this.threads.get(threadId);
    if (!record) return;
    record.eventSinks.delete(sinkId);
    if (record.eventSinks.size === 0 && !record.currentRunId) this.threads.delete(threadId);
  }

  async handleCommand(threadId: string, command: LangchainCommand, ctx?: ProtocolContext): Promise<CommandResponse | ErrorResponse> {
    switch (command.method) {
      case 'run.start': return this.handleRunStart(threadId, command, ctx);
      case 'input.respond': return this.handleInputRespond(threadId, command, ctx);
      case 'state.get': return this.handleStateGet(threadId, command);
      default: return { type: 'error', id: command.id, error: 'unknown_command' as const, message: `Unsupported method: ${command.method}` };
    }
  }

  private async handleRunStart(threadId: string, command: LangchainCommand, ctx?: ProtocolContext): Promise<CommandResponse | ErrorResponse> {
    const params = command.params as RunStartParams | undefined;
    if (!params?.input || typeof params.input !== 'object') return { type: 'error', id: command.id, error: 'invalid_argument' as const, message: 'params.input is required' };
    if (!ctx) return { type: 'error', id: command.id, error: 'invalid_argument' as const, message: 'ProtocolContext required' };

    try {
      await this.healthcheck();
    } catch (err) {
      return { type: 'error', id: command.id, error: 'invalid_argument' as const, message: err instanceof Error ? err.message : String(err) };
    }

    // ── Simulation mode ────────────────────────────────────────────────────
    if (ctx.simulationSteps && ctx.simulationSteps.length > 0) {
      logger.info('[handleRunStart] Starting simulation for thread {threadId} with {count} steps', { threadId, count: ctx.simulationSteps.length });
      const record = this.ensureThread(threadId);
      const abortController = new AbortController();
      record.abortController = abortController;
      record.currentRunId = uuidv4();
      this.startSimulation(threadId, record, ctx.simulationSteps, abortController.signal)
        .catch((err) => logger.error('[handleRunStart] Simulation failed: {error}', { error: err instanceof Error ? err.message : String(err) }));
      return { type: 'success', id: command.id, result: { run_id: record.currentRunId }, meta: { thread_id: threadId, applied_through_seq: record.seq } };
    }

    // ── Real agent mode — await setup, fire-and-forget execution ───────────
    let config: SalesAssistantSkillBuilderDeepAgentThreadConfig;
    let extracted: ExtractedUserMessage | undefined;
    try {
      config = await this.resolveThreadConfig(ctx);
      extracted = this.extractUserMessage(params.input);
      if (!extracted) return { type: 'error', id: command.id, error: 'invalid_argument' as const, message: 'input.messages[0].content must be a string' };
    } catch (err) {
      return { type: 'error', id: command.id, error: 'invalid_argument' as const, message: err instanceof Error ? err.message : String(err) };
    }

    const record = this.ensureThread(threadId);
    const abortController = new AbortController();
    record.abortController = abortController;
    record.currentRunId = uuidv4();

    await this.fanOut(record, { type: 'event', event_id: uuidv4(), seq: ++record.seq, method: 'lifecycle', params: { namespace: [], timestamp: Date.now(), data: { event: 'running' as const } } });

    // Await setup (streamInvoke) — catches buildAgent / agent.stream errors as HTTP errors.
    // Fire-and-forget execution (pumpStream) — runtime errors go via WebSocket lifecycle:failed.
    let stream: AsyncIterable<StreamChunk>;
    try {
      stream = await this.streamInvoke(config, extracted.content, threadId, abortController.signal, extracted.id, record, ctx.modeOverride, ctx.environmentName, ctx.approvalMode);
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        await this.emitFailedEvent(record, err);
      }
      return { type: 'error', id: command.id, error: 'invalid_argument' as const, message: err instanceof Error ? err.message : String(err) };
    }
    this.pumpStream(stream, record, abortController.signal)
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          logger.error('[handleRunStart] Agent stream failed: {error}', { error: err instanceof Error ? err.message : String(err) });
        }
      });

    return { type: 'success', id: command.id, result: { run_id: record.currentRunId }, meta: { thread_id: threadId, applied_through_seq: record.seq } };
  }

  private async handleInputRespond(threadId: string, command: LangchainCommand, ctx?: ProtocolContext): Promise<CommandResponse | ErrorResponse> {
    if (!ctx) return { type: 'error', id: command.id, error: 'invalid_argument' as const, message: 'ProtocolContext required' };
    const params = command.params as Record<string, unknown> | undefined;
    if (!params) return { type: 'error', id: command.id, error: 'invalid_argument' as const, message: 'params required' };

    const decisions = this.extractDecisionsFromResponse(params);
    if (decisions.length === 0) return { type: 'error', id: command.id, error: 'invalid_argument' as const, message: 'Expected interrupt_id+response or responses[]' };

    // ── Simulation resume path ────────────────────────────────────────────
    const record = this.ensureThread(threadId);
    if (record.pendingSimulationSteps && record.pendingSimulationSteps.length > 0) {
      const remaining = record.pendingSimulationSteps;
      record.pendingSimulationSteps = undefined;
      record.simulationInterruptId = undefined;
      const abortController = new AbortController();
      record.abortController = abortController;
      record.currentRunId = uuidv4();
      logger.info('[handleInputRespond] Resuming simulation for thread {threadId} with {count} remaining steps', { threadId, count: remaining.length });
      await this.fanOut(record, {
        type: 'event', event_id: uuidv4(), seq: ++record.seq,
        method: 'lifecycle',
        params: { namespace: [], timestamp: Date.now(), data: { event: 'running' as const } },
      });
      this.startSimulation(threadId, record, remaining, abortController.signal).catch((err) => {
        logger.error('[handleInputRespond] Simulation resume failed: {error}', { error: err instanceof Error ? err.message : String(err) });
      });
      return { type: 'success', id: command.id, result: {}, meta: { thread_id: threadId, applied_through_seq: record.seq } };
    }

    // ── Real agent resume path ────────────────────────────────────────────
    const config = await this.resolveThreadConfig(ctx);
    const abortController = new AbortController();
    record.abortController = abortController;
    record.currentRunId = uuidv4();

    this.startAgentResumeStream(threadId, record, config, decisions, abortController.signal)
      .catch((err) => logger.error('[handleInputRespond] startAgentResumeStream failed: {error}', { error: err instanceof Error ? err.message : String(err) }));
    return { type: 'success', id: command.id, result: {}, meta: { thread_id: threadId, applied_through_seq: record.seq } };
  }

  private async handleStateGet(threadId: string, command: LangchainCommand): Promise<CommandResponse | ErrorResponse> {
    try {
      const state = await this.getThreadState(threadId);
      return { type: 'success', id: command.id, result: state };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('No state found')) {
        return { type: 'success', id: command.id, result: { values: {}, checkpoint: {}, metadata: {}, next: [] } };
      }
      return { type: 'error', id: command.id, error: 'invalid_argument' as const, message: msg };
    }
  }

  // ── Stream Pumping ────────────────────────────────────────────────

  private async *tuplesToObjects(source: AsyncIterable<StreamTuple>): AsyncIterable<StreamChunk> {
    for await (const [namespace, mode, payload] of source) {
      yield { namespace, mode: mode as StreamMode, payload: payload as unknown };
    }
  }

  private async emitFailedEvent(record: ThreadRecord, err: any): Promise<void> {
    const errorMsg = formatClassifiedError(err);
    logger.error('[AgentStream] Failed for thread {threadId}: {error}', { threadId: record.threadId, error: errorMsg });
    await this.fanOut(record, {
      type: 'event', event_id: uuidv4(), seq: ++record.seq,
      method: 'lifecycle',
      params: { namespace: [], timestamp: Date.now(), data: { event: 'failed' as const, error: errorMsg } },
    });
  }

  private async startAgentResumeStream(threadId: string, record: ThreadRecord, config: SalesAssistantSkillBuilderDeepAgentThreadConfig, decisions: SalesAssistantSkillBuilderDecision[], signal: AbortSignal): Promise<void> {
    try {
      const stream = await this.streamResume(config, threadId, decisions, signal, record);
      await this.pumpStream(stream, record, signal);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      await this.emitFailedEvent(record, err);
      throw err;
    }
  }

  private async pumpStream(stream: AsyncIterable<StreamChunk>, record: ThreadRecord, signal: AbortSignal): Promise<void> {
    const subgraphNamespaces = new Set<string>();
    const subgraphErrors = new Map<string, { error: string }>();
    let subagentFailureError: string | null = null;
    let hasInterrupts = false;
    try {
      for await (const chunk of stream) {
        if (signal.aborted) break;
        const { namespace = [], mode, payload } = chunk;

        logger.debug('[pumpStream] chunk received: thread={threadId} mode={mode} ns={ns} payloadKeys={keys}', {
          threadId: record.threadId,
          mode,
          ns: JSON.stringify(namespace),
          keys: payload && typeof payload === 'object' ? Object.keys(payload as Record<string, unknown>).join(',') : typeof payload,
        });

        if (namespace.length > 0) {
          const subgraphNs = namespace.slice(0, 1);
          const nsKey = JSON.stringify(subgraphNs);
          if (!subgraphNamespaces.has(nsKey)) {
            subgraphNamespaces.add(nsKey);
            await this.fanOut(record, {
              type: 'event',
              event_id: uuidv4(),
              seq: ++record.seq,
              method: 'lifecycle',
              params: {
                namespace: subgraphNs,
                timestamp: Date.now(),
                data: {
                  event: 'running',
                  cause: { type: 'toolCall', tool_call_id: subgraphNs[0] },
                },
              },
            });
            await this.fanOut(record, {
              type: 'event',
              event_id: uuidv4(),
              seq: ++record.seq,
              method: 'custom',
              params: {
                namespace: subgraphNs,
                timestamp: Date.now(),
                data: {
                  name: 'subagent-progress',
                  payload: {
                    message: 'Starting code generation…',
                    subagent: SKILL_CODE_GENERATOR_NAME,
                    phase: 'start',
                  },
                },
              },
            });
          }
        }

        for (const event of convertToProtocolEvent({ namespace, mode, payload, seq: 0 })) {
          // Emit human-readable progress while subagent tools run so the UI
          // does not look hung during long codegen cascades.
          if ((event as any).method === 'tools' && (event as any).params?.data?.event === 'tool-started') {
            const ns = (event as any).params.namespace as string[];
            const toolName = String((event as any).params.data.name ?? '');
            const input = ((event as any).params.data.input ?? (event as any).params.data.args) as
              | Record<string, unknown>
              | undefined;
            if (ns?.length > 0 && toolName) {
              const message = humanizeToolProgress(toolName, input);
              if (message) {
                await this.fanOut(record, {
                  type: 'event',
                  event_id: uuidv4(),
                  seq: ++record.seq,
                  method: 'custom',
                  params: {
                    namespace: ns.slice(0, 1),
                    timestamp: Date.now(),
                    data: {
                      name: 'subagent-progress',
                      payload: {
                        message,
                        tool: toolName,
                        phase: 'tool',
                      },
                    },
                  },
                });
              }
            }
          }

          // Track tool-error events per subgraph namespace so we can
          // emit lifecycle:failed instead of lifecycle:completed for
          // subgraphs that encountered errors. The LAST error is kept
          // because task-level errors (e.g. the subagent itself failing)
          // arrive after inner tool errors and are more informative.
          if ((event as any).method === 'tools' && (event as any).params?.data?.event === 'tool-error') {
            const ns = (event as any).params.namespace as string[];
            if (ns.length > 0) {
              const nsPrefix = JSON.stringify(ns.slice(0, 1));
              if (subgraphNamespaces.has(nsPrefix)) {
                const msg = (event as any).params.data.message as string;
                logger.warn('[pumpStream] tool-error in subgraph: thread={threadId} ns={ns} msg={msg}', {
                  threadId: record.threadId,
                  ns: JSON.stringify(ns),
                  msg,
                });
                const classified = formatClassifiedError(new Error(msg));
                subgraphErrors.set(nsPrefix, { error: classified });
                subagentFailureError = classified;
              }
            }
          }

          // Also detect tool-finished events whose output signals a
          // subagent failure — the task tool middleware may return error
          // output instead of throwing.
          if ((event as any).method === 'tools' && (event as any).params?.data?.event === 'tool-finished') {
            const ns = (event as any).params.namespace as string[];
            const output = (event as any).params.data.output;
            if (ns.length > 0 && output != null && typeof output === 'object') {
              const outObj = output as Record<string, unknown>;
              const errVal = outObj.error != null
                ? String(outObj.error)
                : outObj.result === 'error'
                  ? 'Tool returned error result'
                  : undefined;
              if (typeof errVal === 'string') {
                const nsPrefix = JSON.stringify(ns.slice(0, 1));
                if (subgraphNamespaces.has(nsPrefix)) {
                  logger.warn('[pumpStream] tool-finished with error output: thread={threadId} ns={ns} errVal={errVal} outputKeys={outputKeys}', {
                    threadId: record.threadId,
                    ns: JSON.stringify(ns),
                    errVal,
                    outputKeys: Object.keys(outObj).join(','),
                  });
                  const classified = formatClassifiedError(new Error(errVal));
                  subgraphErrors.set(nsPrefix, { error: classified });
                  subagentFailureError = classified;
                }
              }
            }
          }

          (event as any).seq = ++record.seq;
          if (!(event as any).event_id) (event as any).event_id = uuidv4();
          (event as any).params.timestamp = Date.now();
          await this.fanOut(record, event as Event);
        }

        if (mode === 'tasks') {
          const interruptEvents = this.extractInterruptsFromTasks(namespace, payload);
          if (interruptEvents.length > 0) {
            hasInterrupts = true;
            logger.warn('[pumpStream] HITL interrupts extracted from tasks chunk: thread={threadId} count={count} ns={ns}', {
              threadId: record.threadId,
              count: interruptEvents.length,
              ns: JSON.stringify(namespace),
            });
          }
          for (const event of interruptEvents) {
            event.seq = ++record.seq;
            await this.fanOut(record, event);
          }
        }
      }

      if (subagentFailureError && !hasInterrupts) {
        logger.warn('[pumpStream] emitting lifecycle:failed (no interrupts found): thread={threadId} error={error}', {
          threadId: record.threadId,
          error: subagentFailureError,
        });
        await this.fanOut(record, {
          type: 'event', event_id: uuidv4(), seq: ++record.seq,
          method: 'lifecycle',
          params: { namespace: [], timestamp: Date.now(), data: { event: 'failed' as const, error: subagentFailureError } },
        });
      } else if (hasInterrupts) {
        logger.warn('[pumpStream] interrupts found — skipping lifecycle:failed, emitting completed: thread={threadId} hadSubagentError={hadError}', {
          threadId: record.threadId,
          hadError: !!subagentFailureError,
        });
        await this.fanOut(record, { type: 'event', event_id: uuidv4(), seq: ++record.seq, method: 'lifecycle', params: { namespace: [], timestamp: Date.now(), data: { event: 'completed' as const } } });
      } else {
        for (const nsKey of subgraphNamespaces) {
          const err = subgraphErrors.get(nsKey);
          if (err) {
            await this.fanOut(record, {
              type: 'event', event_id: uuidv4(), seq: ++record.seq,
              method: 'lifecycle',
              params: { namespace: JSON.parse(nsKey), timestamp: Date.now(), data: { event: 'failed' as const, error: err.error } },
            });
          } else {
            await this.fanOut(record, {
              type: 'event', event_id: uuidv4(), seq: ++record.seq,
              method: 'lifecycle',
              params: { namespace: JSON.parse(nsKey), timestamp: Date.now(), data: { event: 'completed' as const } },
            });
          }
        }
        await this.fanOut(record, { type: 'event', event_id: uuidv4(), seq: ++record.seq, method: 'lifecycle', params: { namespace: [], timestamp: Date.now(), data: { event: 'completed' as const } } });
      }

      // Clean up the in-memory thread record once the client has closed
      // the WebSocket connection (no sinks) and no run is in progress.
      if (record.eventSinks.size === 0 && !record.currentRunId) {
        this.threads.delete(record.threadId);
        logger.info('[pumpStream] Cleaned up idle thread {threadId}', { threadId: record.threadId });
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        await this.emitFailedEvent(record, err);
      }
      throw err;
    } finally {
      record.currentRunId = undefined;
      record.abortController = undefined;
      record.traceId = undefined;
    }
  }

  private extractInterruptsFromTasks(namespace: string[], payload: unknown): Event[] {
    const tasks = Array.isArray(payload) ? payload : [payload];
    const events: Event[] = [];
    for (const task of tasks) {
      const taskInterrupts = task?.interrupts;
      if (!taskInterrupts?.length) continue;
      for (const int of taskInterrupts) {
        const hitlRequest = int.value as Record<string, unknown> | undefined;

        // Format A: actionRequests-based (from interruptOn config)
        if (hitlRequest?.actionRequests) {
          const actionRequests = hitlRequest.actionRequests as Array<{ name: string; args: Record<string, unknown>; description?: string }>;
          const reviewConfigs = (hitlRequest.reviewConfigs ?? []) as Array<{ actionName: string; allowedDecisions: string[] }>;
          const firstAction = actionRequests[0];
          const firstReview = reviewConfigs[0];
          const toolName = firstAction?.name ?? task.name;
          const allowedDecisions = firstReview?.allowedDecisions ?? ['approve', 'reject'];
          events.push({
            type: 'event', event_id: uuidv4(), seq: 0, method: 'input.requested',
            params: { namespace, timestamp: Date.now(), data: { interrupt_id: int.id ?? `int_${crypto.randomUUID()}`, payload: { actionRequests: [{ name: toolName, args: firstAction?.args ?? {}, allowedDecisions }], reviewConfigs: [{ actionName: toolName, allowedDecisions }] } } },
          });
          continue;
        }

        // Format B: question-based (from ask_user tool)
        if (hitlRequest?.type === 'question' || hitlRequest?.question) {
          const question = (hitlRequest.question ?? hitlRequest.message ?? String(hitlRequest)) as string;
          events.push({
            type: 'event', event_id: uuidv4(), seq: 0, method: 'input.requested',
            params: { namespace, timestamp: Date.now(), data: { interrupt_id: int.id ?? `int_${crypto.randomUUID()}`, payload: { actionRequests: [{ name: 'ask_user', args: { question }, allowedDecisions: ['respond'] }], reviewConfigs: [{ actionName: 'ask_user', allowedDecisions: ['respond'] }], isQuestion: true, question } } },
          });
          continue;
        }

        // Fallback: unknown format
        const toolName = task.name ?? 'unknown';
        events.push({
          type: 'event', event_id: uuidv4(), seq: 0, method: 'input.requested',
          params: { namespace, timestamp: Date.now(), data: { interrupt_id: int.id ?? `int_${crypto.randomUUID()}`, payload: { actionRequests: [{ name: toolName, args: hitlRequest ?? {}, allowedDecisions: ['approve', 'reject'] }], reviewConfigs: [{ actionName: toolName, allowedDecisions: ['approve', 'reject'] }] } } },
        });
      }
    }
    return events;
  }

  private async fanOut(record: ThreadRecord, event: Event): Promise<void> {
    // Stamp the active trace ID onto every fanned-out event so the frontend
    // can correlate protocol events (messages/tools/tasks/lifecycle) to the
    // trace detail modal without relying on the LLM-log callback payload.
    const params = (event as any).params;
    if (record.traceId && params?.data && params.data.traceId === undefined) {
      params.data.traceId = record.traceId;
    }
    record.queuedEvents.push(event);
    if (record.queuedEvents.length > MAX_QUEUED_EVENTS) record.queuedEvents.splice(0, record.queuedEvents.length - MAX_QUEUED_EVENTS);
    let sentCount = 0;
    for (const sink of record.eventSinks.values()) {
      if (!sink.pendingReplay && matchesSinkFilter(sink.filter, event)) {
        await sink.send(event);
        sentCount++;
      }
    }
    if (sentCount === 0 && record.eventSinks.size > 0) {
      logger.debug('[fanOut] Event method={method} filtered out by {sinks} sinks', { method: event.method, sinks: record.eventSinks.size });
    }
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Simulation
  // ════════════════════════════════════════════════════════════════════════════

  /**
   * Runs a simulation by replaying pre-defined steps with realistic delays.
   * Simulation threads live only in memory (no DB persistence).
   */
  private async startSimulation(threadId: string, record: ThreadRecord, steps: SimulationStep[], signal?: AbortSignal): Promise<void> {
    logger.info('[startSimulation] Starting simulation for thread {threadId} with {count} steps, {sinks} sinks', { threadId, count: steps.length, sinks: record.eventSinks.size });
    try {
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        await new Promise((resolve) => setTimeout(resolve, step.delayMs));
        if (signal?.aborted) {
          logger.info('[startSimulation] Aborted for thread {threadId} at step {i}', { threadId, i });
          break;
        }
        if (i % 5 === 0 || step.event.method !== 'values') {
          logger.info('[startSimulation] Step {i}/{total}: method={method} ns={ns}', { i, total: steps.length, method: step.event.method, ns: JSON.stringify(step.event.params.namespace ?? []) });
        }
        await this.fanOut(record, step.event);

        // ── Interrupt: pause simulation and wait for input.respond ──────
        if (step.interrupt) {
          const interruptId = (step.event.params?.data as any)?.interrupt_id ?? `sim_int_${crypto.randomUUID()}`;
          await this.fanOut(record, {
            type: 'event', event_id: uuidv4(), seq: ++record.seq,
            method: 'lifecycle',
            params: { namespace: [], timestamp: Date.now(), data: { event: 'completed' as const } },
          });
          const remaining = steps.slice(i + 1);
          record.pendingSimulationSteps = remaining;
          record.simulationInterruptId = interruptId;
          record.currentRunId = undefined;
          record.abortController = undefined;
          logger.info('[startSimulation] Paused at interrupt for thread {threadId}, interruptId={interruptId}, remaining={remaining}', { threadId, interruptId, remaining: remaining.length });
          return;
        }
      }
      logger.info('[startSimulation] Simulation completed for thread {threadId}', { threadId });
    } catch (err: any) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      logger.error('[startSimulation] Simulation failed for thread {threadId}: {error}', { threadId, error: errorMsg });
      await this.fanOut(record, {
        type: 'event', event_id: uuidv4(), seq: ++record.seq,
        method: 'lifecycle',
        params: { namespace: [], timestamp: Date.now(), data: { event: 'failed' as const, error: errorMsg } },
      });
    } finally {
      // Only clear if not paused at interrupt
      if (!record.pendingSimulationSteps) {
        record.currentRunId = undefined;
        record.abortController = undefined;

        // Clean up idle simulation threads
        if (record.eventSinks.size === 0) {
          this.threads.delete(threadId);
          logger.info('[startSimulation] Cleaned up idle simulation thread {threadId}', { threadId });
        }
      }
    }
  }

  // ── Config Resolution ────────────────────────────────────────────

  private async resolveThreadConfig(ctx: ProtocolContext): Promise<SalesAssistantSkillBuilderDeepAgentThreadConfig> {
    const businessEntity = await this.businessStorage.getBusinessEntityById(ctx.tenantId, ctx.businessEntityId);
    if (!businessEntity) throw new Error(`Business entity not found: ${ctx.businessEntityId.toString()}`);
    const llmConfig = await this.llmConfigService.resolve({ processType: LLMProcessType.CODING_AGENT, tenantId: ctx.tenantId, context: { businessEntityId: ctx.businessEntityId } });
    const codes = [(businessEntity as any).skillsPrimaryLanguageCode, ...((businessEntity as any).skillsSecondaryLanguageCodes ?? [])].filter((c: unknown): c is string => typeof c === 'string' && c.length > 0);
    return { tenantId: ctx.tenantId, businessEntityId: ctx.businessEntityId, businessEntity, llmConfig, mode: DeepAgentRunMode.AUTO, supportedLanguageCodes: codes, defaultTargetLanguage: codes[0] ?? 'en' };
  }

  private extractDecisionsFromResponse(params: Record<string, unknown>): SalesAssistantSkillBuilderDecision[] {
    const responses: InterruptResponseEntry[] = [];
    if (params.interrupt_id && params.response !== undefined) {
      responses.push({ interrupt_id: params.interrupt_id as string, response: params.response });
    } else if (Array.isArray(params.responses)) {
      for (const entry of params.responses) {
        if (entry && typeof entry === 'object' && 'interrupt_id' in entry) responses.push(entry as InterruptResponseEntry);
      }
    }
    return responses.map(({ response }) => this.normalizeDecision(response));
  }

  private normalizeDecision(response: unknown): SalesAssistantSkillBuilderDecision {
    if (typeof response !== 'object' || response === null) return { type: 'respond', message: String(response) };
    const r = response as Record<string, unknown>;
    if (r.type === 'approve') return { type: 'approve' };
    if (r.type === 'reject') return { type: 'reject', message: r.message as string | undefined };
    if (r.type === 'edit' && r.editedAction) return { type: 'edit', editedAction: r.editedAction as EditedAction };
    if (r.type === 'respond' && typeof r.message === 'string') return { type: 'respond', message: r.message };
    if (r.approved === true) return { type: 'approve' };
    if (r.approved === false) return { type: 'reject' };
    return { type: 'respond', message: JSON.stringify(r) };
  }

  private extractUserMessage(input: unknown): ExtractedUserMessage | undefined {
    if (typeof input !== 'object' || input === null) return undefined;
    const r = input as Record<string, unknown>;
    if (r.resume && typeof r.resume === 'object' && r.resume !== null) return { content: JSON.stringify(r.resume) };
    const messages = r.messages;
    if (!Array.isArray(messages) || messages.length === 0) return undefined;
    const first = messages[0];
    if (typeof first !== 'object' || first === null) return undefined;
    const content = (first as Record<string, unknown>).content;
    const id = (first as Record<string, unknown>).id;
    if (typeof content !== 'string') return undefined;
    return { content, id: typeof id === 'string' && id.length > 0 ? id : undefined };
  }
}

// ── Sink Filter Utility ───────────────────────────────────────────────────────

function matchesSinkFilter(filter: EventSinkFilter, event: Event): boolean {
  if (filter.since != null && (event.seq ?? 0) <= filter.since) return false;
  const channel = inferChannel(event);
  if (channel == null) return false;
  if (!filter.channels.has(channel) && !(channel.startsWith('custom:') && filter.channels.has('custom'))) return false;
  if (filter.namespaces == null || filter.namespaces.length === 0) return true;
  return filter.namespaces.some((prefix) => {
    if (!isPrefixMatch(event.params.namespace, prefix)) return false;
    if (filter.depth == null) return true;
    return (event.params.namespace ?? []).length - prefix.length <= filter.depth;
  });
}
