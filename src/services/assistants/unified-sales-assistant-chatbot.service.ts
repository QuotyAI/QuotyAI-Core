import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { hasHandoverStorage, hasSystemLogStorage, IChatAdapter } from './inbox-adapters/chat-adapter.interface.js';
import { ChannelInput } from './inbox-adapters/channel-inputs.js';
import { SalesAssistantConversationState, SalesAssistantAgentRunResult } from '../../schemas/assistants/sales-assistants.schema.js';
import { RouterAction } from '../../schemas/assistants/sales-assistant-pipeline-steps.schema.js';
import { ISkilledAgentRunContext } from '../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import { UnifiedInboxChannelType, SkillNodeLoader } from '../../schemas/enums.schema.js';
import { UnifiedConversationId } from '../../schemas/common.schema.js';
import { LangchainInitModelConfigDoc } from '../../collections/byok.collections.js';
import { SalesAssistantConversationStateDoc } from '../../collections/assistants.collections.js';
import { PipelineRunRecorderService } from '../observability/sales-assistant-pipeline-run-recorder.service.js';
import { ConversationStateService } from './sales-assistant-conversation-state.service.js';
import { ChatbotAdapterRegistryService } from './unified-sales-assistant-chatbot-helpers/chatbot-adapter-registry.service.js';
import { ChatbotPipelineSetupService, PipelineSetupContext } from './unified-sales-assistant-chatbot-helpers/chatbot-pipeline-setup.service.js';
import { DeterministicRouterExecutorService } from './unified-sales-assistant-chatbot-helpers/deterministic-router-executor.service.js';
import { DeterministicCallbackExecutorService } from './unified-sales-assistant-chatbot-helpers/deterministic-callback-executor.service.js';
import { OrderExtractionPhaseService } from './unified-sales-assistant-chatbot-helpers/order-extraction-phase.service.js';
import { AgentExecutionService } from './unified-sales-assistant-chatbot-helpers/agent-execution.service.js';
import { AttachmentSendingService } from './unified-sales-assistant-chatbot-helpers/attachment-sending.service.js';
import { SkillsService } from '../../services/assistants/sales-assistant-skills.service.js';
import type { BusinessEntityDoc } from '../../collections/businesses.collections.js';

interface RunPipelineParams {
  adapter: IChatAdapter;
  businessEntity: BusinessEntityDoc;
  environmentName: string;
  skilledAgentRunContext: ISkilledAgentRunContext;
  conversationId: UnifiedConversationId;
  tenantId: ObjectId;
  conversationState: SalesAssistantConversationState | undefined;
  llmConfig: LangchainInitModelConfigDoc;
  abortSignal: AbortSignal;
  rawMessage?: string;
}

/**
 * Orchestrator for the unified sales assistant chatbot pipeline.
 *
 * Coordinates a multi-phase pipeline:
 * 1. Order extraction (LLM-based structured parameter extraction)
 * 2. Deterministic router (pre-AI conditional logic)
 * 3. AI agent (LLM response generation)
 * 4. Deterministic callbacks (post-AI actions)
 * 5. After-run effects (state persistence, attachment delivery, observability)
 *
 * Public entry points:
 * - processIncomingMessage   вЂ“ full pipeline with outbound side effects
 * - generateSilentSuggestionOnly вЂ“ pipeline without side effects
 *
 * Each phase is delegated to a dedicated single-responsibility service.
 */
@injectable()
export class UnifiedChatbotService {
  private readonly logger = getLogger(UnifiedChatbotService.name);

  constructor(
    private readonly adapterRegistry: ChatbotAdapterRegistryService,
    private readonly pipelineSetupService: ChatbotPipelineSetupService,
    private readonly orderExtractionService: OrderExtractionPhaseService,
    private readonly routerExecutor: DeterministicRouterExecutorService,
    private readonly callbackExecutor: DeterministicCallbackExecutorService,
    private readonly agentExecutionService: AgentExecutionService,
    private readonly attachmentSendingService: AttachmentSendingService,
    private readonly conversationStateService: ConversationStateService,
    private readonly runRecorder: PipelineRunRecorderService,
    private readonly domainService: SkillsService,
  ) { }

  // в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
  // Public API
  // в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ

  /**
   * Process an incoming message through the full pipeline and send responses.
   */
  async processIncomingMessage(
    channelType: UnifiedInboxChannelType,
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    environmentName: string,
    input: ChannelInput,
    abortSignal: AbortSignal,
  ): Promise<SalesAssistantAgentRunResult> {
    this.logger.info(`Processing ${channelType} message for business entity ${businessEntityId}, env ${environmentName}`);

    const setup = await this.pipelineSetupService.setupPipelineRun(channelType, tenantId, businessEntityId, environmentName, input, abortSignal);
    const { adapter, conversationId, assistantPipelineRunId, businessEntity, skilledAgentRunContext } = setup;

    try {
      const runResult = await this.runPipeline({ ...setup, rawMessage: input.message });

      await adapter.sendResponse(conversationId, runResult.messages, skilledAgentRunContext);

      if (runResult.attachmentsInstructionsIdsToSend && runResult.attachmentsInstructionsIdsToSend.length > 0) {
        const salesAssistantQuickConfig = businessEntity.codeBase?.environments[environmentName]?.salesAssistantQuickConfig;
        await this.attachmentSendingService.sendAttachments(
          adapter,
          conversationId,
          runResult.attachmentsInstructionsIdsToSend,
          businessEntity,
          salesAssistantQuickConfig!,
          skilledAgentRunContext,
          tenantId,
        );

        if (hasSystemLogStorage(adapter)) {
          await adapter.storeSystemLog(
            conversationId,
            tenantId,
            `Sent ${runResult.attachmentsInstructionsIdsToSend.length} attachment instruction(s)`,
            { attachmentInstructionIds: runResult.attachmentsInstructionsIdsToSend },
          );
        }
      }

      this.logger.info(`Successfully processed ${channelType} message for conversation ${conversationId}`);

      return {
        messages: runResult.messages,
        attachmentsInstructionsIdsToSend: runResult.attachmentsInstructionsIdsToSend,
        handoverOccurred: runResult.handoverOccurred,
        conversationState: runResult.conversationState,
        assistantPipelineRunId: runResult.assistantPipelineRunId,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      this.logger.error(`AI assistant failed to generate response: ${errorMessage}`, { error });

      await this.runRecorder.failRun(assistantPipelineRunId, Date.now(), errorMessage);

      if (hasSystemLogStorage(adapter)) {
        await adapter.storeSystemLog(conversationId, tenantId, `AI assistant failed to generate response: ${errorMessage}`, {
          error: errorMessage,
          timestamp: new Date(),
        });
      }

      throw error;
    }
  }

  /**
   * Generate a silent suggestion without sending it to the customer.
   * Runs the same agent pipeline as processIncomingMessage but skips all outbound side effects.
   */
  async generateSilentSuggestionOnly(
    channelType: UnifiedInboxChannelType,
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    environmentName: string,
    input: ChannelInput,
    abortSignal: AbortSignal,
  ): Promise<SalesAssistantAgentRunResult> {
    this.logger.info(`Generating suggestion for business entity ${businessEntityId}, env ${environmentName}`);

    const setup = await this.pipelineSetupService.setupPipelineRun(channelType, tenantId, businessEntityId, environmentName, input, abortSignal);

    return this.runPipeline({ ...setup, rawMessage: input.message });
  }

  private async runPipeline(params: RunPipelineParams): Promise<SalesAssistantAgentRunResult> {
    const { adapter, businessEntity, environmentName, skilledAgentRunContext, conversationId, tenantId, conversationState, llmConfig, abortSignal, rawMessage } = params;
    const pipelineStartTime = Date.now();
    const assistantPipelineRunId = skilledAgentRunContext.assistantPipelineRunId!;

    const routerSkills = await this.domainService.loadSkillsByLockedBy(tenantId, businessEntity._id, SkillNodeLoader.ROUTER, environmentName);
    const callbackSkills = await this.domainService.loadSkillsByLockedBy(tenantId, businessEntity._id, SkillNodeLoader.CALLBACK, environmentName);

    const orderParamsBefore = skilledAgentRunContext.conversationState?.latestCustomerOrderInputParameters
      ? { ...skilledAgentRunContext.conversationState?.latestCustomerOrderInputParameters }
      : {};
    await this.orderExtractionService.extract({
      skilledAgentRunContext,
      businessEntity,
      conversationId,
      tenantId,
      assistantPipelineRunId,
      llmConfig,
    });

    const orderInputBeforeRouter = skilledAgentRunContext.conversationState?.latestCustomerOrderInputParameters || {};
    const routerStartTime = Date.now();
    const routerResult = await this.routerExecutor.execute({
      routerSkills,
      orderInput: orderInputBeforeRouter,
      rawMessage: rawMessage || '',
      conversationState,
      runContext: skilledAgentRunContext,
    });

    await this.runRecorder.recordRouterPhase(
      assistantPipelineRunId,
      routerStartTime,
      { orderInputBeforeRouter, rawMessage, messageCount: routerResult.actions.length },
      routerResult.skillResults,
      routerResult.shortCircuited,
      routerResult.actions.length,
    );

    // Handle short-circuit
    const shortCircuitAction = routerResult.actions.find(a => a.type === 'short_circuit');
    if (shortCircuitAction) {
      const messages = routerResult.actions
        .filter((a): a is Extract<RouterAction, { type: 'send_message' }> => a.type === 'send_message')
        .map(a => a.message);
      await this.runRecorder.recordAfterRun(assistantPipelineRunId, [], [], false);
      await this.runRecorder.completeRun(assistantPipelineRunId, pipelineStartTime);
      return { messages, attachmentsInstructionsIdsToSend: [], handoverOccurred: false, conversationState, assistantPipelineRunId };
    }

    // Process router actions
    const routerProcessingResult = await this.processRouterActions(
      routerResult.actions,
      adapter,
      skilledAgentRunContext,
      conversationId,
      tenantId,
    );

    if (routerProcessingResult.handoverOccurred && !skilledAgentRunContext.salesAssistantQuickConfig?.notifyCustomerBeforeHandover) {
      await this.runRecorder.recordAfterRun(assistantPipelineRunId, [], [], true, routerResult.actions.find(a => a.type === 'handover')?.reason);
      await this.runRecorder.completeRun(assistantPipelineRunId, pipelineStartTime);
      return {
        messages: routerProcessingResult.preAiMessages,
        attachmentsInstructionsIdsToSend: routerProcessingResult.attachmentsInstructionsIdsToSend,
        handoverOccurred: true,
        conversationState: skilledAgentRunContext.conversationState,
        assistantPipelineRunId,
      };
    }

    // Refresh orderInput after router mutations
    const orderInput = skilledAgentRunContext.conversationState?.latestCustomerOrderInputParameters || {};

    // в”Ђв”Ђ Phase 3: AI Agent в”Ђв”Ђ
    const aiResponse = await this.agentExecutionService.execute(skilledAgentRunContext, llmConfig, assistantPipelineRunId);

    if (abortSignal.aborted) {
      throw new Error('Request was aborted');
    }

    if (skilledAgentRunContext.handoverOccurred) {
      if (hasHandoverStorage(adapter)) {
        await adapter.storeHandoverEvent(conversationId, tenantId, true, 'system', 'Handover detected during message processing');
      }

      if (!skilledAgentRunContext.salesAssistantQuickConfig?.notifyCustomerBeforeHandover) {
        await this.runRecorder.recordAfterRun(assistantPipelineRunId, [], [], true, 'Handover detected during AI processing');
        await this.runRecorder.completeRun(assistantPipelineRunId, pipelineStartTime);
        return {
          messages: routerProcessingResult.preAiMessages,
          attachmentsInstructionsIdsToSend: routerProcessingResult.attachmentsInstructionsIdsToSend,
          handoverOccurred: true,
          conversationState: skilledAgentRunContext.conversationState,
          assistantPipelineRunId,
        };
      }
    }

    // в”Ђв”Ђ Phase 4: Deterministic Callbacks в”Ђв”Ђ
    const callbackStartTime = Date.now();
    const callbackResults = await this.callbackExecutor.execute({
      businessEntity,
      callbackSkills,
      orderInput,
      aiResponse: aiResponse.aiMessages.join('\n'),
      tenantId,
      adapter,
      conversationId,
      runContext: skilledAgentRunContext,
      conversationState,
    });

    await this.runRecorder.recordCallbackPhase(
      assistantPipelineRunId,
      callbackStartTime,
      { orderInput, aiResponse: aiResponse.aiMessages.join('\n').slice(0, 200) },
      callbackResults.skillResults,
      callbackResults.skillResults.reduce((sum, r) => sum + r.actions.length, 0),
    );

    // в”Ђв”Ђ Phase 5: After-run effects в”Ђв”Ђ
    const orderParamsAfter = skilledAgentRunContext.conversationState?.latestCustomerOrderInputParameters || {};
    const stateChanges: Array<{ key: string; from: unknown; to: unknown }> = [];
    for (const key of new Set([...Object.keys(orderParamsBefore), ...Object.keys(orderParamsAfter)])) {
      if (JSON.stringify(orderParamsBefore[key]) !== JSON.stringify(orderParamsAfter[key])) {
        stateChanges.push({ key, from: orderParamsBefore[key], to: orderParamsAfter[key] });
      }
    }

    await this.runRecorder.recordAfterRun(assistantPipelineRunId, [], stateChanges, skilledAgentRunContext.handoverOccurred, undefined);
    await this.runRecorder.completeRun(assistantPipelineRunId, pipelineStartTime);

    return {
      messages: [...routerProcessingResult.preAiMessages, ...aiResponse.aiMessages],
      attachmentsInstructionsIdsToSend: [
        ...aiResponse.attachmentsInstructionsIdsToSend,
        ...routerProcessingResult.attachmentsInstructionsIdsToSend,
      ],
      handoverOccurred: skilledAgentRunContext.handoverOccurred,
      conversationState: skilledAgentRunContext.conversationState,
      assistantPipelineRunId,
    };
  }

  // в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
  // Router action processing
  // в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ

  private async processRouterActions(
    actions: RouterAction[],
    adapter: IChatAdapter,
    skilledAgentRunContext: ISkilledAgentRunContext,
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
  ): Promise<{
    preAiMessages: string[];
    attachmentsInstructionsIdsToSend: string[];
    handoverOccurred: boolean;
  }> {
    const preAiMessages: string[] = [];
    const attachmentsInstructionsIdsToSend: string[] = [];
    let handoverOccurred = false;

    for (const action of actions) {
      switch (action.type) {
        case 'send_message':
          preAiMessages.push(action.message);
          break;
        case 'send_linked_attachments':
          attachmentsInstructionsIdsToSend.push(...action.attachmentIds);
          break;
        case 'update_state': {
          const updatedParams = {
            ...(skilledAgentRunContext.conversationState?.latestCustomerOrderInputParameters || {}),
            [action.key]: action.value,
          };
          if (skilledAgentRunContext.conversationState) {
            skilledAgentRunContext.conversationState.latestCustomerOrderInputParameters = updatedParams;
          } else {
            skilledAgentRunContext.conversationState = { latestCustomerOrderInputParameters: updatedParams } as unknown as SalesAssistantConversationStateDoc;
          }
          await this.conversationStateService.updateLatestCustomerOrderInputParameters(tenantId, conversationId, updatedParams);
          break;
        }
        case 'handover':
          handoverOccurred = true;
          if (hasHandoverStorage(adapter)) {
            await adapter.storeHandoverEvent(conversationId, tenantId, true, 'system', action.reason);
          }
          break;
        case 'noop':
        case 'short_circuit':
          break;
      }
    }

    if (handoverOccurred) {
      skilledAgentRunContext.handoverOccurred = true;
    }

    return { preAiMessages, attachmentsInstructionsIdsToSend, handoverOccurred };
  }

}

