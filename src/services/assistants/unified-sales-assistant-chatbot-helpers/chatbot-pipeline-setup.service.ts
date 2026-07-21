import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { LlmConfigService } from '../../llm-config.service.js';
import { BusinessStorage } from '../../../storage/businesses/business-storage.js';
import { PipelineRunRecorderService } from '../../observability/sales-assistant-pipeline-run-recorder.service.js';
import { ChatbotAdapterRegistryService } from './chatbot-adapter-registry.service.js';
import { hasConversationState } from '../inbox-adapters/chat-adapter.interface.js';
import { ChannelInput } from '../inbox-adapters/channel-inputs.js';
import { ObjectId } from 'mongodb';
import { LLMProcessType, UnifiedInboxChannelType, LLMAgentId } from '../../../schemas/enums.schema.js';
import type { IChatAdapter } from '../inbox-adapters/chat-adapter.interface.js';
import type { ISkilledAgentRunContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import type { UnifiedConversationId } from '../../../schemas/common.schema.js';
import type { SalesAssistantConversationState } from '../../../schemas/assistants/sales-assistants.schema.js';
import type { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';
import type { BusinessEntityDoc } from '../../../collections/businesses.collections.js';

/**
 * Pipeline setup context – result of the setup phase.
 */
export interface PipelineSetupContext {
  businessEntity: BusinessEntityDoc;
  environmentName: string;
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
 * - Validates the business entity exists and the environment is available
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
    private readonly businessStorage: BusinessStorage,
    private readonly adapterRegistry: ChatbotAdapterRegistryService,
    private readonly runRecorder: PipelineRunRecorderService,
  ) {}

  async setupPipelineRun(
    channelType: UnifiedInboxChannelType,
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    environmentName: string,
    input: ChannelInput,
    abortSignal: AbortSignal,
  ): Promise<PipelineSetupContext> {
    if (abortSignal.aborted) {
      throw new Error('Request was aborted');
    }

    const businessEntity = await this.businessStorage.getBusinessEntityById(tenantId, businessEntityId);
    if (!businessEntity) {
      throw new Error(`Business entity not found: ${businessEntityId}, tenantId=${tenantId}`);
    }

    const envHead = businessEntity.codeBase?.environments[environmentName];
    if (!envHead) {
      throw new Error(`Environment "${environmentName}" not found for business entity ${businessEntityId}`);
    }

    const llmConfig = await this.llmConfigService.resolve({
      processType: LLMProcessType.CHAT_AGENT,
      tenantId,
      agentId: LLMAgentId.AI_LANGCHAIN_CHAT_SKILLED_SALES,
      context: {
        businessEntityId: businessEntity._id,
      },
    });

    const adapter = this.adapterRegistry.getRequiredAdapter(channelType);

    const conversationId = adapter.getConversationId(input);
    const assistantPipelineRunId = new ObjectId();

    await this.runRecorder.createRun(
      tenantId,
      businessEntity._id,
      assistantPipelineRunId,
      conversationId,
      channelType,
      input.message,
    );

    const skilledAgentRunContext = await adapter.buildSkilledAgentRunContext(
      tenantId,
      businessEntity,
      environmentName,
      input,
      llmConfig,
      abortSignal,
    );

    skilledAgentRunContext.assistantPipelineRunId = assistantPipelineRunId;

    const conversationState = hasConversationState(adapter)
      ? adapter.getConversationState(input)
      : undefined;

    return { businessEntity, environmentName, llmConfig, adapter, conversationId, assistantPipelineRunId, skilledAgentRunContext, conversationState, tenantId, abortSignal };
  }

}