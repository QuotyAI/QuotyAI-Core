import { injectable } from 'tsyringe';
import { ObjectId, Filter } from 'mongodb';
import { QuotyAIMongoDb } from '../config/database.config.js';
import {
  LangchainObservabilityRunDoc,
  SalesAssistantPipelineRunDoc,
} from '../collections/observability.collections.js';
import { UnifiedConversationId } from '../collections/omnichannel.collections.js';
import { LLMAgentId, LLMProvider, UnifiedInboxChannelType } from '../schemas/enums.schema.js';
import { LlmSelectionStrategy } from '../collections/byok.collections.js';
import { Run } from '@langchain/core/tracers/base';

export interface CreatePipelineRunInput {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  assistantId: ObjectId;
  conversationId?: UnifiedConversationId;
  channelType?: UnifiedInboxChannelType;
  customerMessage?: string;
  status: 'running' | 'completed' | 'failed';
  totalDurationMs: number;
  phases: SalesAssistantPipelineRunDoc['phases'];
}

export interface CreateObservabilityRunInput {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  llmAgentId: LLMAgentId;
  llmAgentDescription?: string;
  llmProvider?: LLMProvider;
  llmModel?: string;
  llmBaseUrl?: string;
  llmSelectionStrategy?: LlmSelectionStrategy;
  llmModelConfigCount?: number;
  llmModelConfigId?: ObjectId;
  llmOverrideId?: ObjectId;
  correlationConversationId?: UnifiedConversationId;
  assistantPipelineRunId?: ObjectId;
  assistantBuildId?: ObjectId;
  langchainRunId: string;
  traceId?: string;
  langchainRawRun: Run;
}

export interface FindObservabilityRunsFilter {
  tenantId?: ObjectId;
  businessEntityId?: ObjectId;
  llmAgentId?: LLMAgentId;
  correlationConversationId?: UnifiedConversationId;
  assistantPipelineRunId?: ObjectId;
  assistantBuildId?: ObjectId;
  limit?: number;
  offset?: number;
}

@injectable()
export class ObservabilityStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  // ── Pipeline Runs ──────────────────────────────────────

  async createPipelineRun(input: CreatePipelineRunInput): Promise<SalesAssistantPipelineRunDoc> {
    const doc: SalesAssistantPipelineRunDoc = {
      _id: new ObjectId(),
      tenantId: input.tenantId,
      businessEntityId: input.businessEntityId,
      assistantId: input.assistantId,
      conversationId: input.conversationId,
      channelType: input.channelType,
      customerMessage: input.customerMessage,
      status: input.status,
      totalDurationMs: input.totalDurationMs,
      phases: input.phases,
      createdAt: new Date(),
    };
    await this.db.salesAssistantRunsCollection.insertOne(doc);
    return doc;
  }

  async findPipelineRunById(id: ObjectId): Promise<SalesAssistantPipelineRunDoc | null> {
    return this.db.salesAssistantRunsCollection.findOne({ _id: id, deletedAt: { $exists: false } });
  }

  async findPipelineRunsByTenant(tenantId: ObjectId, limit: number = 50, offset: number = 0): Promise<SalesAssistantPipelineRunDoc[]> {
    return this.db.salesAssistantRunsCollection
      .find({ tenantId, deletedAt: { $exists: false } })
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .toArray();
  }

  async findPipelineRunsByAssistantId(assistantId: ObjectId): Promise<SalesAssistantPipelineRunDoc[]> {
    return this.db.salesAssistantRunsCollection
      .find({ assistantId, deletedAt: { $exists: false } })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async updatePipelineRun(id: ObjectId, updates: Partial<SalesAssistantPipelineRunDoc>): Promise<boolean> {
    const result = await this.db.salesAssistantRunsCollection.updateOne(
      { _id: id, deletedAt: { $exists: false } },
      { $set: { ...updates, completedAt: updates.status === 'completed' || updates.status === 'failed' ? new Date() : undefined } },
    );
    return result.modifiedCount > 0;
  }

  // ── LangChain Observability ────────────────────────────

  async createObservabilityRun(input: CreateObservabilityRunInput): Promise<LangchainObservabilityRunDoc> {
    const doc: LangchainObservabilityRunDoc = {
      _id: new ObjectId(),
      tenantId: input.tenantId,
      businessEntityId: input.businessEntityId,
      llmAgentId: input.llmAgentId,
      llmAgentDescription: input.llmAgentDescription,
      llmProvider: input.llmProvider,
      llmModel: input.llmModel,
      llmBaseUrl: input.llmBaseUrl,
      llmSelectionStrategy: input.llmSelectionStrategy,
      llmModelConfigCount: input.llmModelConfigCount,
      llmModelConfigId: input.llmModelConfigId,
      llmOverrideId: input.llmOverrideId,
      correlationConversationId: input.correlationConversationId,
      assistantPipelineRunId: input.assistantPipelineRunId,
      assistantBuildId: input.assistantBuildId,
      langchainRunId: input.langchainRunId,
      traceId: input.traceId,
      langchainRawRun: input.langchainRawRun,
      createdAt: new Date(),
    };
    await this.db.langchainObservabilityRunsCollection.insertOne(doc);
    return doc;
  }

  async findObservabilityRunsByFilter(filter: FindObservabilityRunsFilter): Promise<LangchainObservabilityRunDoc[]> {
    const query: Filter<LangchainObservabilityRunDoc> = {};
    if (filter.tenantId) query.tenantId = filter.tenantId;
    if (filter.businessEntityId) query.businessEntityId = filter.businessEntityId;
    if (filter.llmAgentId) query.llmAgentId = filter.llmAgentId;
    if (filter.correlationConversationId) query.correlationConversationId = filter.correlationConversationId;
    if (filter.assistantPipelineRunId) query.assistantPipelineRunId = filter.assistantPipelineRunId;
    if (filter.assistantBuildId) query.assistantBuildId = filter.assistantBuildId;

    return this.db.langchainObservabilityRunsCollection
      .find(query)
      .sort({ createdAt: -1 })
      .skip(filter.offset ?? 0)
      .limit(filter.limit ?? 50)
      .toArray();
  }

  // ── Pipeline Run extensions ────────────────────────────

  async completePipelineRun(runId: ObjectId, totalDurationMs: number): Promise<void> {
    await this.db.salesAssistantRunsCollection.updateOne(
      { _id: runId, deletedAt: { $exists: false } },
      { $set: { status: 'completed', totalDurationMs, completedAt: new Date() } },
    );
  }

  async failPipelineRun(runId: ObjectId, error: string, totalDurationMs: number): Promise<void> {
    await this.db.salesAssistantRunsCollection.updateOne(
      { _id: runId, deletedAt: { $exists: false } },
      {
        $set: {
          status: 'failed',
          totalDurationMs,
          completedAt: new Date(),
          'phases.afterRun': {
            status: 'failed',
            startTime: Date.now(),
            endTime: Date.now(),
            durationMs: 0,
            error,
            attachmentsSent: [],
            stateChanges: [],
            handoverOccurred: false,
          },
        },
      },
    );
  }

  async updatePipelineRunPhase(runId: ObjectId, phaseName: string, phaseData: Record<string, unknown>): Promise<void> {
    const updateKey = `phases.${phaseName}`;
    await this.db.salesAssistantRunsCollection.updateOne(
      { _id: runId, deletedAt: { $exists: false } },
      { $set: { [updateKey]: phaseData } },
    );
  }

  async aggregatePipelineRunStats(tenantId: ObjectId): Promise<any> {
    const pipeline = [
      { $match: { tenantId, deletedAt: { $exists: false } } },
      {
        $group: {
          _id: null,
          totalRuns: { $sum: 1 },
          completedRuns: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          failedRuns: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
          averageDurationMs: { $avg: '$totalDurationMs' },
          totalPhases: {
            $sum: {
              $add: [
                { $cond: [{ $ifNull: ['$phases.orderExtraction', false] }, 1, 0] },
                { $cond: [{ $ifNull: ['$phases.deterministicRouter', false] }, 1, 0] },
                { $cond: [{ $ifNull: ['$phases.aiAgent', false] }, 1, 0] },
                { $cond: [{ $ifNull: ['$phases.deterministicCallback', false] }, 1, 0] },
                { $cond: [{ $ifNull: ['$phases.afterRun', false] }, 1, 0] },
              ],
            },
          },
          routerInstructions: { $sum: { $size: { $ifNull: ['$phases.deterministicRouter.instructionResults', []] } } },
          callbackInstructions: { $sum: { $size: { $ifNull: ['$phases.deterministicCallback.instructionResults', []] } } },
          shortCircuits: { $sum: { $cond: [{ $ifNull: ['$phases.deterministicRouter.shortCircuited', false] }, 1, 0] } },
          handovers: { $sum: { $cond: [{ $ifNull: ['$phases.afterRun.handoverOccurred', false] }, 1, 0] } },
        },
      },
      {
        $project: {
          _id: 0,
          totalRuns: 1,
          completedRuns: 1,
          failedRuns: 1,
          averageDurationMs: { $round: ['$averageDurationMs', 2] },
          averagePhasesPerRun: { $round: [{ $divide: ['$totalPhases', '$totalRuns'] }, 2] },
          routerInstructionCount: 1,
          callbackInstructionCount: 1,
          shortCircuitCount: 1,
          handoverCount: 1,
        },
      },
    ];

    const [stats] = await this.db.salesAssistantRunsCollection.aggregate(pipeline).toArray();
    return stats || null;
  }

  // ── Observability Run extensions ───────────────────────

  async insertObservabilityRunDoc(doc: LangchainObservabilityRunDoc): Promise<void> {
    await this.db.langchainObservabilityRunsCollection.insertOne(doc);
  }

  async softDeleteObservabilityRun(tenantId: ObjectId, traceId: ObjectId): Promise<boolean> {
    const result = await this.db.langchainObservabilityRunsCollection.updateOne(
      { tenantId, _id: traceId },
      { $set: { deletedAt: new Date() } },
    );
    return result.matchedCount > 0;
  }

  async softDeleteObservabilityRunsByConversation(tenantId: ObjectId, conversationId: string): Promise<number> {
    const result = await this.db.langchainObservabilityRunsCollection.updateMany(
      { tenantId, 'correlationConversationId.value': conversationId },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount;
  }

  // ── Soft delete extensions ─────────────────────────────

  async softDeletePipelineRun(tenantId: ObjectId, runId: ObjectId): Promise<boolean> {
    const result = await this.db.salesAssistantRunsCollection.updateOne(
      { _id: runId, tenantId },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async softDeletePipelineRunsByConversation(tenantId: ObjectId, conversationId: string): Promise<number> {
    const result = await this.db.salesAssistantRunsCollection.updateMany(
      {
        tenantId,
        'conversationId.value': conversationId,
        deletedAt: { $exists: false },
      },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount;
  }

  async findPipelineRunsByConversation(
    tenantId: ObjectId,
    conversationId: string,
    options: { limit?: number; before?: Date } = {},
  ): Promise<SalesAssistantPipelineRunDoc[]> {
    const query: Record<string, unknown> = {
      tenantId,
      'conversationId.value': conversationId,
      deletedAt: { $exists: false },
    };
    if (options.before) {
      query.createdAt = { $lt: options.before };
    }
    return this.db.salesAssistantRunsCollection
      .find(query)
      .sort({ createdAt: -1 })
      .limit(options.limit || 50)
      .toArray();
  }

  async findPipelineRunsByBusinessEntityWithOptions(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    options: { limit?: number; before?: Date } = {},
  ): Promise<SalesAssistantPipelineRunDoc[]> {
    const query: Record<string, unknown> = {
      tenantId,
      businessEntityId,
      deletedAt: { $exists: false },
    };
    if (options.before) {
      query.createdAt = { $lt: options.before };
    }
    return this.db.salesAssistantRunsCollection
      .find(query)
      .sort({ createdAt: -1 })
      .limit(options.limit || 50)
      .toArray();
  }

  async findPipelineRunsByAssistantWithOptions(
    tenantId: ObjectId,
    assistantId: ObjectId,
    options: { limit?: number; before?: Date } = {},
  ): Promise<SalesAssistantPipelineRunDoc[]> {
    const query: Record<string, unknown> = {
      tenantId,
      assistantId,
      deletedAt: { $exists: false },
    };
    if (options.before) {
      query.createdAt = { $lt: options.before };
    }
    return this.db.salesAssistantRunsCollection
      .find(query)
      .sort({ createdAt: -1 })
      .limit(options.limit || 50)
      .toArray();
  }

  async findObservabilityRunsByConversation(
    tenantId: ObjectId,
    conversationId: string,
    options?: { limit?: number; before?: Date },
  ): Promise<LangchainObservabilityRunDoc[]> {
    const filter: Record<string, unknown> = {
      tenantId,
      deletedAt: { $exists: false },
      'correlationConversationId.value': conversationId,
    };
    if (options?.before) {
      (filter.createdAt as Record<string, unknown>) ??= {};
      (filter.createdAt as Record<string, unknown>).$lt = options.before;
    }
    let cursor = this.db.langchainObservabilityRunsCollection.find(filter).sort({ createdAt: -1 });
    if (options?.limit) {
      cursor = cursor.limit(options.limit);
    }
    return cursor.toArray();
  }

  async findObservabilityRunsByBusinessEntity(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    options?: { limit?: number; before?: Date },
  ): Promise<LangchainObservabilityRunDoc[]> {
    const filter: Record<string, unknown> = {
      tenantId,
      businessEntityId,
      deletedAt: { $exists: false },
    };
    if (options?.before) {
      (filter.createdAt as Record<string, unknown>) ??= {};
      (filter.createdAt as Record<string, unknown>).$lt = options.before;
    }
    let cursor = this.db.langchainObservabilityRunsCollection.find(filter).sort({ createdAt: -1 });
    if (options?.limit) {
      cursor = cursor.limit(options.limit);
    }
    return cursor.toArray();
  }

  async findObservabilityRunsByAssistantId(
    tenantId: ObjectId,
    assistantId: ObjectId,
    options?: { limit?: number; before?: Date },
  ): Promise<LangchainObservabilityRunDoc[]> {
    const filter: Record<string, unknown> = {
      tenantId,
      assistantId,
      deletedAt: { $exists: false },
    };
    if (options?.before) {
      (filter.createdAt as Record<string, unknown>) ??= {};
      (filter.createdAt as Record<string, unknown>).$lt = options.before;
    }
    let cursor = this.db.langchainObservabilityRunsCollection.find(filter).sort({ createdAt: -1 });
    if (options?.limit) {
      cursor = cursor.limit(options.limit);
    }
    return cursor.toArray();
  }

  async findObservabilityRunById(tenantId: ObjectId, traceId: ObjectId): Promise<LangchainObservabilityRunDoc | null> {
    return this.db.langchainObservabilityRunsCollection.findOne({
      tenantId,
      _id: traceId,
      deletedAt: { $exists: false },
    });
  }

  async findObservabilityRunsByMessageId(tenantId: ObjectId, messageId: string): Promise<LangchainObservabilityRunDoc[]> {
    return this.db.langchainObservabilityRunsCollection.find({
      tenantId,
      deletedAt: { $exists: false },
      'langchainRawRun.extra.metadata.message_id': messageId,
    }).sort({ createdAt: -1 }).toArray();
  }

  async findObservabilityRunsByPipelineRunId(tenantId: ObjectId, runId: ObjectId): Promise<LangchainObservabilityRunDoc[]> {
    return this.db.langchainObservabilityRunsCollection.find({
      tenantId,
      deletedAt: { $exists: false },
      assistantPipelineRunId: runId,
    }).sort({ createdAt: -1 }).toArray();
  }

  async findObservabilityRunsByTraceId(tenantId: ObjectId, traceId: string): Promise<LangchainObservabilityRunDoc[]> {
    return this.db.langchainObservabilityRunsCollection.find({
      tenantId,
      traceId,
      deletedAt: { $exists: false },
    }).sort({ createdAt: -1 }).toArray();
  }

  async findObservabilityRunByLangchainRunId(tenantId: ObjectId, langchainRunId: string): Promise<LangchainObservabilityRunDoc | null> {
    return this.db.langchainObservabilityRunsCollection.findOne({
      tenantId,
      langchainRunId,
      deletedAt: { $exists: false },
    });
  }
}
