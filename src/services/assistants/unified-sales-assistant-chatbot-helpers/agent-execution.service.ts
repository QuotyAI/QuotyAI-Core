import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { LangchainChatSkilledSalesAgentService, CustomerAssistantResponse } from '../../../ai-agents/chat-reply-deepagent/ai-langchain-chat-skilled-sales.agent.js';
import { SalesAssistantPipelineRunRecorderService } from '../../observability/sales-assistant-pipeline-run-recorder.service.js';
import { ISkilledAgentRunContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';

/**
 * Executes the AI agent (LLM) phase of the chatbot pipeline.
 * Delegates to LangchainChatSkilledSalesAgentService and records observability.
 */
@injectable()
export class AgentExecutionService {
  private readonly logger = getLogger(AgentExecutionService.name);

  constructor(
    private readonly langchainChatSkilledSalesAgentService: LangchainChatSkilledSalesAgentService,
    private readonly runRecorder: SalesAssistantPipelineRunRecorderService,
  ) {}

  async execute(
    skilledAgentRunContext: ISkilledAgentRunContext,
    llmConfig: LangchainInitModelConfigDoc,
    assistantPipelineRunId: ObjectId,
  ): Promise<CustomerAssistantResponse> {
    const aiAgentStartTime = Date.now();
    let aiResponse: CustomerAssistantResponse;
    try {
      aiResponse = await this.langchainChatSkilledSalesAgentService.generateCustomerResponse(skilledAgentRunContext);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      await this.runRecorder.recordAiAgentPhase(assistantPipelineRunId, aiAgentStartTime, undefined, undefined, undefined, undefined, undefined, errMsg);
      throw err;
    }

    await this.runRecorder.recordAiAgentPhase(
      assistantPipelineRunId,
      aiAgentStartTime,
      llmConfig.model,
      undefined,
      aiResponse.aiMessages.join('\n').slice(0, 300),
      aiResponse.llmRunId ? [aiResponse.llmRunId] : undefined,
      skilledAgentRunContext.handoverOccurred,
    );

    return aiResponse;
  }
}