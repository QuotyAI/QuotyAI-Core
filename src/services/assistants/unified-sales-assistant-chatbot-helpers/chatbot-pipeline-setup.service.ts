import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { LlmConfigService } from '../../llm-config.service.js';
import { AssistantStorage } from '../../../storage/assistants/assistant-storage.js';
import { SalesAssistantPipelineRunRecorderService } from '../../observability/sales-assistant-pipeline-run-recorder.service.js';
import { ChatbotAdapterRegistryService } from './chatbot-adapter-registry.service.js';
import { hasConversationState } from '../inbox-adapters/chat-adapter.interface.js';
import { ChannelInput } from '../inbox-adapters/channel-inputs.js';
import { ObjectId } from 'mongodb';
import { LLMProcessType, UnifiedInboxChannelType, LLMAgentId } from '../../../schemas/enums.schema.js';
import { SalesBusinessAssistant } from '../../../schemas/assistants/sales-assistants.schema.js';
import type { IChatAdapter } from '../inbox-adapters/chat-adapter.interface.js';
import type { ISkilledAgentRunContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import type { UnifiedConversationId } from '../../../schemas/common.schema.js';
import type { SalesAssistantConversationState } from '../../../schemas/assistants/sales-assistants.schema.js';
import type { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';

/**
 * Pipeline setup context – result of the setup phase.
 */
export interface PipelineSetupContext {
  assistant: SalesBusinessAssistant;
  llmConfig: LangchainInitModelConfigDoc;
  adapter: IChatAdapter;
  conversationId: UnifiedConversationId;
  assistantPipelineRunId: ObjectId;
  skilledAgentRunContext: ISkilledAgentRunContext;
  conversationState: SalesAssistantConversationState | undefined;
  tenantId: ObjectId;
  abortSignal: AbortSignal;
}

/**
 * Handles the initial setup phase of the chatbot pipeline:
 * - Validates the assistant exists and is active
 * - Resolves LLM configuration
 * - Resolves the channel adapter
 * - Builds the skilled agent run context
 * - Creates the initial run record
 */
@injectable()
export class ChatbotPipelineSetupService {
  private readonly logger = getLogger(ChatbotPipelineSetupService.name);

  constructor(
    private readonly llmConfigService: LlmConfigService,
    private readonly assistantStorage: AssistantStorage,
    private readonly adapterRegistry: ChatbotAdapterRegistryService,
    private readonly runRecorder: SalesAssistantPipelineRunRecorderService,
  ) {}

  async setupPipelineRun(
    channelType: UnifiedInboxChannelType,
    tenantId: ObjectId,
    assistantId: ObjectId,
    input: ChannelInput,
    abortSignal: AbortSignal,
  ): Promise<PipelineSetupContext> {
    if (abortSignal.aborted) {
      throw new Error('Request was aborted');
    }

    const assistant = await this.assistantStorage.findSalesAssistantById(tenantId, assistantId);
    if (!assistant) {
      throw new Error(`Sales assistant not found: ${assistantId}, tenantId=${tenantId}`);
    }
    if (!assistant.isActive) {
      throw new Error(`Sales assistant ${assistantId} is not active`);
    }

    const llmConfig = await this.llmConfigService.resolve({
      processType: LLMProcessType.SALES_ASSISTANT,
      tenantId,
      agentId: LLMAgentId.AI_LANGCHAIN_CHAT_SKILLED_SALES,
      context: {
        assistantId: assistant._id,
        businessEntityId: assistant.businessEntityId,
      },
    });

    const adapter = this.adapterRegistry.getRequiredAdapter(channelType);

    const conversationId = adapter.getConversationId(input);
    const assistantPipelineRunId = new ObjectId();

    await this.runRecorder.createRun(
      tenantId,
      assistant.businessEntityId,
      assistantId,
      assistantPipelineRunId,
      conversationId,
      channelType,
      input.message,
    );

    const skilledAgentRunContext = await adapter.buildSkilledAgentRunContext(
      tenantId,
      assistant,
      input,
      llmConfig,
      abortSignal,
    );

    skilledAgentRunContext.assistantPipelineRunId = assistantPipelineRunId;

    const conversationState = hasConversationState(adapter)
      ? adapter.getConversationState(input)
      : undefined;

    return { assistant, llmConfig, adapter, conversationId, assistantPipelineRunId, skilledAgentRunContext, conversationState, tenantId, abortSignal };
  }

}