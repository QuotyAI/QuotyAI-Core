import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { z } from 'zod';
import { initChatModel } from 'langchain/chat_models/universal';
import { SalesBusinessAssistant } from '../../schemas/assistants/sales-assistants.schema.js';
import { BusinessEntity } from '../../schemas/businesses/business-entities.schema.js';
import { LlmConversationHistoryMessage, LlmConversationHistoryMessageSchema } from '../../schemas/common.schema.js';
import { LangchainInitModelConfigDoc } from '../../collections/byok.collections.js';
import { SalesAssistantSkillsService } from '../../services/assistants/sales-assistant-skills.service.js';
import { LOCKED_SKILL_NAMES, SkillNodeLoader, SalesAssistantLockedSkillResource } from '../../schemas/enums.schema.js';

export interface SalesAssistantDemoConversationResponse {
  conversationHistory: LlmConversationHistoryMessage[];
  nextUserMessage: string;
}

const SalesDemoConversationSchema = z.object({
  conversationHistory: z.array(LlmConversationHistoryMessageSchema).describe('Array of messages forming the conversation history, ending with an AI message'),
  nextUserMessage: z.string().describe('The next customer message for continuing the conversation')
}).describe('Schema for generating demo conversations with conversation history and next user message');

@injectable()
export class AiSalesAssistantDemoConversationAgentService {
  private readonly logger = getLogger(AiSalesAssistantDemoConversationAgentService.name);

  constructor(
    private readonly domainService: SalesAssistantSkillsService,
  ) {
    this.logger.info('AiSalesAssistantDemoConversationAgentService initialized');
  }

  async generateDemoConversation(
    assistant: SalesBusinessAssistant,
    businessEntity: BusinessEntity,
    llmConfig: LangchainInitModelConfigDoc,
  ): Promise<SalesAssistantDemoConversationResponse> {
    this.logger.info(`Generating demo conversation for assistant: ${assistant.name}, business: ${businessEntity.name}`);

    try {
      const prompt = await this.buildPrompt(assistant, businessEntity);
      this.logger.debug(`Prompt generated: ${prompt.systemPrompt.length} characters`);

      const llm = await initChatModel(llmConfig.model, { ...llmConfig.additionalConfig });
      const result = await llm.invoke([new SystemMessage(prompt.systemPrompt), new HumanMessage(prompt.userMessage)]);
      const llmResult = SalesDemoConversationSchema.parse(JSON.parse((result.content as string).replace(/```json\s*/g, '').replace(/```\s*$/g, '').trim()));

      this.logger.info(`Successfully generated demo conversation with ${llmResult.conversationHistory.length} messages`);
      return { conversationHistory: llmResult.conversationHistory, nextUserMessage: llmResult.nextUserMessage };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to generate demo conversation: ${errMsg}`, error as Error);
      throw error;
    }
  }

  private async buildPrompt(assistant: SalesBusinessAssistant, businessEntity: BusinessEntity): Promise<{ systemPrompt: string; userMessage: string }> {
    const businessEntityInfo = { name: businessEntity.name, industry: businessEntity.primaryIndustry, currency: businessEntity.currency };
    const instructions = await this.buildAssistantInstructions(assistant, businessEntity);
    const availableSkills = await this.getAvailableSkills(assistant);
    const orderSchema = await this.domainService.findSkillFileContent(
      assistant.tenantId, assistant.businessEntityId,
      LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA],
      SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON,
    );

    const systemPrompt = `<role>You are an expert conversation designer specializing in creating realistic demo conversations for sales assistants.</role>

<task>Generate a realistic demo conversation that demonstrates how customers would interact with a sales assistant.</task>

<assistant-instructions>
${instructions}
</assistant-instructions>

<business-entity-info>
${JSON.stringify(businessEntityInfo, null, 2)}
</business-entity-info>

<user-config>
${JSON.stringify(assistant.quickConfig, null, 2)}
</user-config>

<available-skills>
${availableSkills.join(', ')}
</available-skills>

${orderSchema ? `<order-schema>\n${orderSchema}\n</order-schema>` : ''}`;

    return { systemPrompt, userMessage: 'Generate a demo conversation following the instructions above.' };
  }

  private async buildAssistantInstructions(assistant: SalesBusinessAssistant, businessEntity: BusinessEntity): Promise<string> {
    const parts: string[] = [];
    parts.push(`You are a sales assistant for ${businessEntity.name}.`);

    if (assistant.description) parts.push(assistant.description);

    return parts.join('\n');
  }

  private async getAvailableSkills(assistant: SalesBusinessAssistant): Promise<string[]> {
    const skills: string[] = ['FAQ'];
    const { tenantId, businessEntityId } = assistant;

    if (await this.domainService.hasSkillFile(tenantId, businessEntityId, LOCKED_SKILL_NAMES[SkillNodeLoader.PRICING_FORMULA], SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS)) skills.push('Quotation');
    if (await this.domainService.hasSkillFile(tenantId, businessEntityId, LOCKED_SKILL_NAMES[SkillNodeLoader.SCHEDULING_FUNCTION], SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS)) skills.push('Scheduling');
    if (await this.domainService.hasSkillFile(tenantId, businessEntityId, LOCKED_SKILL_NAMES[SkillNodeLoader.OFFERINGS_SCHEMA], SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON)) skills.push('Offerings');
    if (await this.domainService.hasSkillFile(tenantId, businessEntityId, LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA], SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON)) skills.push('Order');
    if (assistant.quickConfig?.notifyCustomerBeforeHandover !== undefined) skills.push('Handover');

    return skills;
  }
}
