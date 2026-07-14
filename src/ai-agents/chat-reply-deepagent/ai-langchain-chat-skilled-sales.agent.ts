import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { HumanMessage } from '@langchain/core/messages';
import { initChatModel, createAgent, modelFallbackMiddleware } from 'langchain';
import { SkillsDirectoryService } from './sales-skills/skills-directory.service.js';
import { SalesAgentPromptBuilder } from './prompt-components/sales-agent-prompt.builder.js';
import { ISkilledAgentRunContext, IAttachmentSkillContext } from './sales-skills/sales-skill-channel-contexts.interfaces.js';
import { LLMAgentId } from '../../schemas/enums.schema.js';
import { LangchainObservabilityService } from '../../services/observability/langchain-observability.service.js';
import { ObjectId } from 'mongodb';

export interface CustomerAssistantResponse {
  aiMessages: string[];
  attachmentsInstructionsIdsToSend: string[];
  llmRunId?: ObjectId; // it is 'llm run id', not 'sales assistant run id'
}

@injectable()
export class LangchainChatSkilledSalesAgentService {
  private readonly logger = getLogger(LangchainChatSkilledSalesAgentService.name);

  constructor(
    private readonly personalizedSalesAgentSkillsService: SkillsDirectoryService,
    private readonly salesAgentPromptBuilder: SalesAgentPromptBuilder,
    private readonly langchainObservabilityService: LangchainObservabilityService,
  ) {
    this.logger.info('SkilledSalesAgentService initialized');
  }

  async generateCustomerResponse(
    context: ISkilledAgentRunContext,
  ): Promise<CustomerAssistantResponse> {
    const llmConfig = context.toolsLlmConfig;
    this.logger.debug(`Initializing agent with model: ${llmConfig.model}`);

    // Build system and human prompts
    const skillsInstructions = await this.personalizedSalesAgentSkillsService.getSkillsInstructions(context);
    const tools = await this.personalizedSalesAgentSkillsService.getLangchainTools(context);
    const { systemPrompt } = await this.salesAgentPromptBuilder.buildSystemPrompt(context, skillsInstructions);
    const humanPrompt = this.salesAgentPromptBuilder.buildHumanPrompt(context);

    // Create decoupled trace session + tracer
    const { session, tracer, traceId } = await this.langchainObservabilityService.createTraceSessionAndTracer({
      tenantId: context.tenantId,
      businessEntityId: context.businessEntity._id,
      agentType: 'chat-assistant',
      agentId: undefined,
      agentDescription: LLMAgentId.AI_LANGCHAIN_CHAT_SKILLED_SALES,
      llmProvider: llmConfig.provider,
      llmModel: llmConfig.model,
      llmBaseUrl: llmConfig.baseUrl,
      llmSelectionStrategy: llmConfig.selectionStrategy,
      llmModelConfigCount: llmConfig.modelConfigs?.length,
      llmModelConfigId: llmConfig._modelConfigId,
      llmOverrideId: llmConfig._llmOverrideId,
      assistantPipelineRunId: context.assistantPipelineRunId,
      correlationConversationId: context.unifiedConversationId,
    });

    const middlewares = [];

    const modelConfigs = llmConfig.modelConfigs ?? [];
    for (const cfg of modelConfigs) {
      const model = await initChatModel(cfg.model, { ...cfg.additionalConfig });
      middlewares.push(modelFallbackMiddleware(model));
    }

    const primaryModel = await initChatModel(llmConfig.model, {
      ...llmConfig.additionalConfig,
    });

    const agent = createAgent({
      model: primaryModel,
      tools: tools,
      middleware: middlewares,
      systemPrompt: systemPrompt
    });

    let responseText: string;
    try {
      const result = await agent.invoke({
        messages: [new HumanMessage(humanPrompt)]
      }, {
        context: { salesContext: {} },
        signal: context.abortSignal,
        callbacks: [tracer],
        runId: traceId,
      });

      responseText = result.messages[result.messages.length - 1].text;
      await this.langchainObservabilityService.updateTraceSession(traceId, { status: 'completed', endTime: Date.now() });
    } catch (err) {
      await this.langchainObservabilityService.updateTraceSession(traceId, { status: 'failed', endTime: Date.now() });
      this.logger.error('LangchainChatSkilledSalesAgentService error {*}', { err })
      throw err;
    }

    this.logger.info(`Successfully generated customer service response`);
    const parts = (responseText || "I'm sorry, I encountered an issue processing your request.")
      .split('---')
      .map((part: string) => part.trim())
      .filter((part: string) => part.length > 0)

    return {
      aiMessages: parts.length > 3
        ? [parts.join('\n\n')]
        : parts.length > 0
          ? parts
          : ["I'm sorry, I encountered an issue processing your request."],
      attachmentsInstructionsIdsToSend: (context as IAttachmentSkillContext).attachmentsInstructionsIdsToSend || [],
      llmRunId: session._id,
    };
  }
}
