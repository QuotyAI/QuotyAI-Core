import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { UnifiedConversationId } from '../../schemas/common.schema.js';
import { UnifiedInboxChannelType } from '../../schemas/enums.schema.js';
import { ObservabilityStorage } from '../../storage/observability-storage.js';

@injectable()
export class SalesAssistantPipelineRunRecorderService {
  private readonly logger = getLogger(SalesAssistantPipelineRunRecorderService.name);

  constructor(
    private readonly observabilityStorage: ObservabilityStorage,
  ) {}

  async createRun(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    assistantId: ObjectId,
    assistantPipelineRunId: ObjectId,
    conversationId?: UnifiedConversationId,
    channelType?: UnifiedInboxChannelType,
    customerMessage?: string,
  ): Promise<void> {
    try {
      await this.observabilityStorage.createPipelineRun({
        tenantId,
        businessEntityId,
        assistantId,
        _id: assistantPipelineRunId,
        conversationId,
        channelType,
        customerMessage,
        status: 'running',
      } as any);
    } catch (error) {
      this.logger.error(`Failed to create run ${assistantPipelineRunId}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async recordOrderExtraction(
    assistantPipelineRunId: ObjectId,
    input: Record<string, unknown> | undefined,
    output: Record<string, unknown> | undefined,
    llmRunIds?: ObjectId[],
  ): Promise<void> {
    const now = Date.now();
    await this.updatePhase(assistantPipelineRunId, 'orderExtraction', {
      status: output ? 'success' : 'skipped',
      startTime: now,
      endTime: now,
      durationMs: 0,
      input: input || {},
      output: output || {},
      llmRunIds: llmRunIds || [],
    });
  }

  async recordRouterPhase(
    assistantPipelineRunId: ObjectId,
    startTime: number,
    context: Record<string, unknown>,
    skillResults: Array<{
      skillId: string;
      skillName: string;
      skillContent: string;
      generatedCode: string;
      actions: unknown[];
      durationMs: number;
      success: boolean;
      error?: string;
    }>,
    shortCircuited: boolean,
    totalActions: number,
  ): Promise<void> {
    const endTime = Date.now();
    await this.updatePhase(assistantPipelineRunId, 'deterministicRouter', {
      status: skillResults.length === 0 ? 'no_instructions' : 'success',
      startTime,
      endTime,
      durationMs: endTime - startTime,
      context,
      instructionResults: skillResults,
      shortCircuited,
      totalActionsProduced: totalActions,
    });
  }

  async recordAiAgentPhase(
    assistantPipelineRunId: ObjectId,
    startTime: number,
    modelUsed?: string,
    tokenUsage?: { prompt: number; completion: number; total: number },
    responsePreview?: string,
    llmRunIds?: ObjectId[],
    handoverOccurred?: boolean,
    error?: string,
  ): Promise<void> {
    const endTime = Date.now();
    const phaseData: Record<string, unknown> = {
      status: error ? 'failed' : 'success',
      startTime,
      endTime,
      durationMs: endTime - startTime,
      modelUsed,
      tokenUsage,
      responsePreview,
      handoverOccurred: handoverOccurred || false,
      error,
    };
    if (llmRunIds !== undefined) {
      phaseData.llmRunIds = llmRunIds;
    }
    await this.updatePhase(assistantPipelineRunId, 'aiAgent', phaseData);
  }

  async recordCallbackPhase(
    assistantPipelineRunId: ObjectId,
    startTime: number,
    context: Record<string, unknown>,
    skillResults: Array<{
      skillId: string;
      skillName: string;
      skillContent: string;
      generatedCode: string;
      actions: unknown[];
      durationMs: number;
      success: boolean;
      error?: string;
    }>,
    totalActions: number,
  ): Promise<void> {
    const endTime = Date.now();
    await this.updatePhase(assistantPipelineRunId, 'deterministicCallback', {
      status: skillResults.length === 0 ? 'no_instructions' : 'success',
      startTime,
      endTime,
      durationMs: endTime - startTime,
      context,
      skillResults,
      totalActionsProduced: totalActions,
    });
  }

  async recordAfterRun(
    assistantPipelineRunId: ObjectId,
    attachmentsSent: Array<{ instructionId: string; attachmentId: string; success: boolean; error?: string }>,
    stateChanges: Array<{ key: string; from: unknown; to: unknown }>,
    handoverOccurred: boolean,
    handoverReason?: string,
    error?: string,
  ): Promise<void> {
    const now = Date.now();
    await this.updatePhase(assistantPipelineRunId, 'afterRun', {
      status: error ? 'failed' : 'success',
      startTime: now,
      endTime: now,
      durationMs: 0,
      attachmentsSent,
      stateChanges,
      handoverOccurred,
      handoverReason,
      error,
    });
  }

  async completeRun(assistantPipelineRunId: ObjectId, startTime: number): Promise<void> {
    const totalDurationMs = Date.now() - startTime;
    await this.observabilityStorage.updatePipelineRun(assistantPipelineRunId, {
      status: 'completed',
      totalDurationMs,
    } as any);
  }

  async failRun(assistantPipelineRunId: ObjectId, startTime: number, error: string): Promise<void> {
    const totalDurationMs = Date.now() - startTime;
    await this.observabilityStorage.updatePipelineRun(assistantPipelineRunId, {
      status: 'failed',
      totalDurationMs,
    } as any);
  }

  private async updatePhase(id: ObjectId, phaseName: string, phaseData: Record<string, unknown>): Promise<void> {
    const updateKey = `phases.${phaseName}`;
    await (this.observabilityStorage as any).db.salesAssistantRunsCollection.updateOne(
      { _id: id, deletedAt: { $exists: false } },
      { $set: { [updateKey]: phaseData } },
    );
  }
}
