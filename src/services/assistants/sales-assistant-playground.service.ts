import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { UnifiedSalesAssistantChatbotService } from './unified-sales-assistant-chatbot.service.js';
import { LlmConfigService } from '../llm-config.service.js';
import { AssistantStorage } from '../../storage/assistants/assistant-storage.js';
import { BusinessStorage } from '../../storage/businesses/business-storage.js';
import { AiSalesAssistantDemoConversationAgentService } from '../../ai-agents/playground/ai-sales-assistant-demo-conversation.agent.js';
import { eventBus } from '../event-bus.js';
import { LLMProcessType, MessageDirection, MessageStatusEnum, StatelessApiChannelType, UnifiedInboxChannelType } from '../../schemas/enums.schema.js';
import { LLMAgentId } from '../../schemas/enums.schema.js';
import { StatelessApiChannelInput } from './inbox-adapters/channel-inputs.js';
import { StatelessApiAdapter } from './inbox-adapters/stateless-api.adapter.js';
import { LangchainChatSkilledSalesAgentService } from '../../ai-agents/chat-reply-deepagent/ai-langchain-chat-skilled-sales.agent.js';
import { ObjectId } from 'mongodb';
import { GenerateDemoConversationRequest, GenerateDemoConversationResponse, ProcessSalesAssistantMessageRequest, DebugPipelineResponse } from '../../schemas/assistants/sales-assistant-playground.schema.js';
import { BaseOmnichannelMessageResponse } from '../../schemas/omnichannel/native-inbox-common.schema.js';

/**
 * Service for Sales Assistant API
 * Handles direct AI assistant access without inbox dependencies
 * Stateless by default, with optional session tracking
 */
@injectable()
export class SalesAssistantPlaygroundService {
    private readonly logger = getLogger(SalesAssistantPlaygroundService.name);

    constructor(
        private readonly unifiedChatbotService: UnifiedSalesAssistantChatbotService,
        private readonly llmConfigService: LlmConfigService,
        private readonly assistantStorage: AssistantStorage,
        private readonly businessStorage: BusinessStorage,
        private readonly demoConversationAgent: AiSalesAssistantDemoConversationAgentService,
        private readonly statelessApiAdapter: StatelessApiAdapter,
        private readonly langchainAgent: LangchainChatSkilledSalesAgentService,
    ) { }

    /**
     * Process a message through the sales assistant
     * @param assistantId - The assistant ID
     * @param tenantId - The tenant ID
     * @param request - The message request
     * @returns Promise with the processed message response
     */
    async processMessage(
        assistantId: ObjectId,
        tenantId: ObjectId,
        request: ProcessSalesAssistantMessageRequest,
        conversationId: ObjectId
    ): Promise<BaseOmnichannelMessageResponse> {
        this.logger.info(`Processing message for assistant ${assistantId}`);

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
                assistantId,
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
        this.logger.info(`Generating demo conversation for assistant ${request.assistantId}`);

        // Get the sales assistant
        const assistant = await this.assistantStorage.findSalesAssistantById(tenantId, request.assistantId);
        if (!assistant) {
            throw new Error(`Sales assistant not found: ${request.assistantId}`);
        }

        // Get the business entity
        const businessEntity = await this.businessStorage.getBusinessEntityById(tenantId, request.businessEntityId);
        if (!businessEntity) {
            throw new Error(`Business entity not found: ${request.businessEntityId}`);
        }

        // Get LLM configuration for the assistant
        const llmConfig = await this.llmConfigService.resolve({
            processType: LLMProcessType.SALES_ASSISTANT,
            tenantId,
            agentId: LLMAgentId.AI_SALES_ASSISTANT_DEMO,
            context: {
                businessEntityId: request.businessEntityId,
            },
        });

        // Generate the demo conversation
        const result = await this.demoConversationAgent.generateDemoConversation(
            assistant,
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
        assistantId: ObjectId,
        tenantId: ObjectId,
        message: string,
    ): Promise<DebugPipelineResponse> {
        const startTime = Date.now();
        this.logger.info(`Debug pipeline for assistant ${assistantId}`);

        const assistant = await this.assistantStorage.findSalesAssistantById(tenantId, assistantId);
        if (!assistant) throw new Error('Sales assistant not found');

        const llmConfig = await this.llmConfigService.resolve({
            processType: LLMProcessType.SALES_ASSISTANT,
            tenantId,
            agentId: LLMAgentId.AI_LANGCHAIN_CHAT_SKILLED_SALES,
            context: { assistantId: assistant._id, businessEntityId: assistant.businessEntityId },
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
            tenantId, assistant, input, llmConfig, new AbortController().signal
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