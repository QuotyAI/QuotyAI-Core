import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { QuotyAIMongoDb } from '../config/database.config.js';
import {
  SalesAssistantPipelineRunDoc,
  LangChainRunDoc,
  CreateLangChainRunInput,
} from '../collections/observability.collections.js';
import type { RunUpdate } from 'langsmith/schemas';
import { UnifiedConversationId } from '../collections/omnichannel.collections.js';
import { UnifiedInboxChannelType } from '../schemas/enums.schema.js';

export interface CreatePipelineRunInput {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  conversationId?: UnifiedConversationId;
  channelType?: UnifiedInboxChannelType;
  customerMessage?: string;
  status: 'running' | 'completed' | 'failed';
  totalDurationMs: number;
  phases: SalesAssistantPipelineRunDoc['phases'];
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
      conversationId: input.conversationId,
      channelType: input.channelType,
      customerMessage: input.customerMessage,
      status: input.status,
      totalDurationMs: input.totalDurationMs,
      phases: input.phases,
      createdAt: new Date(),
    };
    await this.db.pipelineRunsCollection.insertOne(doc);
    return doc;
  }

  async findPipelineRunById(id: ObjectId): Promise<SalesAssistantPipelineRunDoc | null> {
    return this.db.pipelineRunsCollection.findOne({ _id: id, deletedAt: { $exists: false } });
  }

  async findPipelineRunsByTenant(tenantId: ObjectId, limit: number = 50, offset: number = 0): Promise<SalesAssistantPipelineRunDoc[]> {
    return this.db.pipelineRunsCollection
      .find({ tenantId, deletedAt: { $exists: false } })
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .toArray();
  }

  async findPipelineRunsByBusinessEntityId(businessEntityId: ObjectId): Promise<SalesAssistantPipelineRunDoc[]> {
    return this.db.pipelineRunsCollection
      .find({ businessEntityId, deletedAt: { $exists: false } })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async updatePipelineRun(id: ObjectId, updates: Partial<SalesAssistantPipelineRunDoc>): Promise<boolean> {
    const result = await this.db.pipelineRunsCollection.updateOne(
      { _id: id, deletedAt: { $exists: false } },
      { $set: { ...updates, completedAt: updates.status === 'completed' || updates.status === 'failed' ? new Date() : undefined } },
    );
    return result.modifiedCount > 0;
  }

  async completePipelineRun(runId: ObjectId, totalDurationMs: number): Promise<void> {
    await this.db.pipelineRunsCollection.updateOne(
      { _id: runId, deletedAt: { $exists: false } },
      { $set: { status: 'completed', totalDurationMs, completedAt: new Date() } },
    );
  }

  async failPipelineRun(runId: ObjectId, error: string, totalDurationMs: number): Promise<void> {
    await this.db.pipelineRunsCollection.updateOne(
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
    await this.db.pipelineRunsCollection.updateOne(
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

    const [stats] = await this.db.pipelineRunsCollection.aggregate(pipeline).toArray();
    return stats || null;
  }

  async softDeletePipelineRun(tenantId: ObjectId, runId: ObjectId): Promise<boolean> {
    const result = await this.db.pipelineRunsCollection.updateOne(
      { _id: runId, tenantId },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async softDeletePipelineRunsByConversation(tenantId: ObjectId, conversationId: string): Promise<number> {
    const result = await this.db.pipelineRunsCollection.updateMany(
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
    return this.db.pipelineRunsCollection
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
    return this.db.pipelineRunsCollection
      .find(query)
      .sort({ createdAt: -1 })
      .limit(options.limit || 50)
      .toArray();
  }

  // ── LangChain Runs (official persistence format) ──────

  /**
   * Insert a LangChain run document.
   * Called by `MongoDBLangSmithClient.createRun()` with the official
   * `RunCreate` DTO plus business context.
   */
  async insertLangChainRun(input: CreateLangChainRunInput): Promise<LangChainRunDoc> {
    const doc: LangChainRunDoc = {
      _id: new ObjectId(),
      ...input,
      createdAt: new Date(),
    };
    await this.db.langChainRunsCollection.insertOne(doc);
    return doc;
  }

  /**
   * Update a LangChain run document.
   * Called by `MongoDBLangSmithClient.updateRun()` with the official
   * `RunUpdate` DTO (outputs, error, end_time, extra, etc.).
   */
  async updateLangChainRun(runId: string, run: RunUpdate): Promise<void> {
    const { id, ...updates } = run;
    await this.db.langChainRunsCollection.updateOne(
      { id: runId },
      { $set: updates },
    );
  }

  async findRunsByTraceId(traceId: string): Promise<LangChainRunDoc[]> {
    return this.db.langChainRunsCollection
      .find({ trace_id: traceId })
      .sort({ dotted_order: 1 })
      .toArray();
  }

  async findRunsByTraceIdAndType(traceId: string, runType: string): Promise<LangChainRunDoc[]> {
    return this.db.langChainRunsCollection
      .find({ trace_id: traceId, run_type: runType })
      .sort({ dotted_order: 1 })
      .toArray();
  }

  async findRunByRunId(runId: string): Promise<LangChainRunDoc | null> {
    return this.db.langChainRunsCollection.findOne({ id: runId });
  }

  async findChildRuns(parentRunId: string): Promise<LangChainRunDoc[]> {
    return this.db.langChainRunsCollection
      .find({ parent_run_id: parentRunId })
      .sort({ dotted_order: 1 })
      .toArray();
  }

  async findRunsByMessageId(messageId: string): Promise<LangChainRunDoc[]> {
    return this.db.langChainRunsCollection
      .find({ 'extra.metadata.message_id': messageId })
      .sort({ createdAt: -1 })
      .toArray();
  }

  // ── Root Run Queries ─────────────────────────────────

  /**
   * Find root runs (no parent_run_id) by tenant and business entity.
   * The root run IS the trace session — its businessContext carries tenant/agent metadata.
   */
  async findRootRunsByBusinessEntity(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    options?: { limit?: number; before?: Date },
  ): Promise<LangChainRunDoc[]> {
    const query: Record<string, unknown> = {
      'businessContext.tenantId': tenantId,
      'businessContext.businessEntityId': businessEntityId,
      parent_run_id: { $exists: false },
    };
    if (options?.before) {
      query.createdAt = { $lt: options.before };
    }
    return this.db.langChainRunsCollection
      .find(query)
      .sort({ createdAt: -1 })
      .limit(options?.limit ?? 50)
      .toArray();
  }

  /**
   * Find the root run for a given trace ID.
   */
  async findRootRunByTraceId(traceId: string): Promise<LangChainRunDoc | null> {
    return this.db.langChainRunsCollection.findOne({
      trace_id: traceId,
      parent_run_id: { $exists: false },
    });
  }

}
