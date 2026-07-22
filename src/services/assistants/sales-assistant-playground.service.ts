import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { UnifiedChatbotService } from './unified-sales-assistant-chatbot.service.js';
import { LlmConfigService } from '../llm-config.service.js';
import { BusinessStorage } from '../../storage/businesses/business-storage.js';
import { AiSalesAssistantDemoConversationAgentService } from '../../ai-agents/playground/ai-sales-assistant-demo-conversation.agent.js';
import { eventBus } from '../realtime-event-bus-for-frontend.js';
import { LLMProcessType, MessageDirection, MessageStatusEnum, StatelessApiChannelType, UnifiedInboxChannelType, BusinessCodeBaseEnvironmentName } from '../../schemas/enums.schema.js';
import { LLMAgentId } from '../../schemas/enums.schema.js';
import { StatelessApiChannelInput } from './inbox-adapters/channel-inputs.js';
import { StatelessApiAdapter } from './inbox-adapters/stateless-api.adapter.js';
import { LangchainChatSkilledSalesAgentService } from '../../ai-agents/chat-reply-deepagent/ai-langchain-chat-skilled-sales.agent.js';
import { ObjectId } from 'mongodb';
import { GenerateDemoConversationRequest, GenerateDemoConversationResponse, ProcessSalesAssistantPlaygroundMessageRequest, DebugPipelineResponse } from '../../schemas/assistants/sales-assistant-playground.schema.js';
import { BaseOmnichannelMessageResponse } from '../../schemas/omnichannel/native-inbox-common.schema.js';

/**
 * Service for Sales Assistant Playground
 * Handles direct AI assistant access without inbox dependencies
 * Stateless by default, with optional session tracking
 */
@injectable()
export class PlaygroundService {
    private readonly logger = getLogger(PlaygroundService.name);

    constructor(
        private readonly unifiedChatbotService: UnifiedChatbotService,
        private readonly llmConfigService: LlmConfigService,
        private readonly businessStorage: BusinessStorage,
        private readonly demoConversationAgent: AiSalesAssistantDemoConversationAgentService,
        private readonly statelessApiAdapter: StatelessApiAdapter,
        private readonly langchainAgent: LangchainChatSkilledSalesAgentService,
    ) { }

    /**
     * Process a message through the sales assistant
     * @param businessEntityId - The business entity ID
     * @param tenantId - The tenant ID
     * @param request - The message request
     * @returns Promise with the processed message response
     */
    async processMessage(
        businessEntityId: ObjectId,
        tenantId: ObjectId,
        request: ProcessSalesAssistantPlaygroundMessageRequest,
        conversationId: ObjectId,
        environmentName: string = BusinessCodeBaseEnvironmentName.LIVE,
    ): Promise<BaseOmnichannelMessageResponse> {
        this.logger.info(`Processing message for business entity ${businessEntityId}, env ${environmentName}`);

        // Get or create session
        try {
            // Build channel input for the unified chatbot service
            const input: StatelessApiChannelInput = {
                tenantId,
                conversationId: conversationId,
                message: request.message,
                customerId: request.customerId,
                customerName: request.customerName,
                responseFormat: request.responseFormat,
                conversationState: request.conversationState,
                conversationHistory: request.conversationHistory
            };

            const incomingMessage: BaseOmnichannelMessageResponse = {
                _id: new ObjectId(),
                tenantId,
                conversationId,
                inboxId: new ObjectId(),
                direction: MessageDirection.INBOUND,
                status: MessageStatusEnum.SENT,
                channel: StatelessApiChannelType.STATELESS_API as UnifiedInboxChannelType,
                text: request.message,
                createdAt: new Date(),
                visibleForCustomer: true,
                visibleForAi: true,
            };
            eventBus.emit('message:new', {
                messageId: incomingMessage._id,
                conversationId,
                inboxId: incomingMessage.inboxId,
                tenantId,
                channel: StatelessApiChannelType.STATELESS_API,
            });

            const result = await this.unifiedChatbotService.processIncomingMessage(
                StatelessApiChannelType.STATELESS_API,
                tenantId,
                businessEntityId,
                environmentName,
                input,
                new AbortController().signal,
            );

            const aiResponse: BaseOmnichannelMessageResponse = {
                _id: new ObjectId(),
                tenantId,
                conversationId,
                inboxId: new ObjectId(),
                direction: MessageDirection.INBOUND,
                status: MessageStatusEnum.SENT,
                channel: StatelessApiChannelType.STATELESS_API as UnifiedInboxChannelType,
                text: result.messages[result.messages.length - 1],
                createdAt: new Date(),
                visibleForCustomer: true,
                visibleForAi: true,
                metadata: { assistantPipelineRunId: result.assistantPipelineRunId },
            };
            eventBus.emit('message:new', {
                messageId: aiResponse._id,
                conversationId,
                inboxId: aiResponse.inboxId,
                tenantId,
                channel: StatelessApiChannelType.STATELESS_API,
            });
            return aiResponse;
        } catch (error) {
            this.logger.error(`Failed to process message: ${error}`);
            throw error;
        }
    }

    /**
     * Generate a demo conversation
     * @param request - Demo conversation request
     * @param tenantId - The tenant ID
     * @returns Demo conversation response
     */
    async generateDemoConversation(
        request: GenerateDemoConversationRequest,
        tenantId: ObjectId,
    ): Promise<GenerateDemoConversationResponse> {
        this.logger.info(`Generating demo conversation for business entity ${request.businessEntityId}`);

        // Get the business entity
        const businessEntity = await this.businessStorage.getBusinessEntityById(tenantId, request.businessEntityId);
        if (!businessEntity) {
            throw new Error(`Business entity not found: ${request.businessEntityId}`);
        }

        // Get LLM configuration
        const llmConfig = await this.llmConfigService.resolve({
            processType: LLMProcessType.CHAT_AGENT,
            tenantId,
            agentId: LLMAgentId.AI_SALES_ASSISTANT_DEMO,
            context: {
                businessEntityId: request.businessEntityId,
            },
        });

        // Generate the demo conversation
        const result = await this.demoConversationAgent.generateDemoConversation(
            businessEntity,
            llmConfig
        );

        this.logger.info(`Successfully generated demo conversation with ${result.conversationHistory.length} messages`);

        return {
            conversationHistory: result.conversationHistory,
            nextUserMessage: result.nextUserMessage,
        };
    }

    async debugPipeline(
        businessEntityId: ObjectId,
        tenantId: ObjectId,
        message: string,
        environmentName: string = BusinessCodeBaseEnvironmentName.LIVE,
    ): Promise<DebugPipelineResponse> {
        const startTime = Date.now();
        this.logger.info(`Debug pipeline for business entity ${businessEntityId}, env ${environmentName}`);

        const businessEntity = await this.businessStorage.getBusinessEntityById(tenantId, businessEntityId);
        if (!businessEntity) throw new Error('Business entity not found');

        const llmConfig = await this.llmConfigService.resolve({
            processType: LLMProcessType.CHAT_AGENT,
            tenantId,
            agentId: LLMAgentId.AI_LANGCHAIN_CHAT_SKILLED_SALES,
            context: { businessEntityId: businessEntity._id },
        });

        const conversationId = new ObjectId();
        const input: StatelessApiChannelInput = {
            tenantId,
            conversationId,
            message,
            customerId: undefined,
            customerName: undefined,
            responseFormat: undefined,
            conversationState: undefined,
            conversationHistory: undefined,
        };

        const runContext = await this.statelessApiAdapter.buildSkilledAgentRunContext(
            tenantId, businessEntity, environmentName, input, llmConfig, new AbortController().signal
        );
        runContext.assistantPipelineRunId = new ObjectId();

        let aiResponse: string | null = null;
        let aiError: string | undefined;
        try {
            const aiResult = await this.langchainAgent.generateCustomerResponse(runContext);
            aiResponse = aiResult.aiMessages.join('\n');
        } catch (error: unknown) {
            aiError = (error as Error).message;
        }

        return {
            aiResponse,
            aiError,
            durationMs: Date.now() - startTime,
        };
    }
}