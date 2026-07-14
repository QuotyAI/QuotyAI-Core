import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { initChatModel } from 'langchain/chat_models/universal';
import { ISkilledAgentRunContext } from '../sales-skills/sales-skill-channel-contexts.interfaces.js';
import { convertJsonSchemaToZod } from 'zod-from-json-schema';
import { LangchainObservabilityService } from '../../../services/observability/langchain-observability.service.js';
import { LLMAgentId } from '../../../schemas/enums.schema.js';
import { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';

interface OrderExtractionRequest {
  dialog: {
    content: string;
  };
  businessEntityName: string;
  businessIndustries: string[];
  orderJsonSchema: string;
  currency?: string;
  timezone?: string;
}

@injectable()
export class AiOrderInputExtractionFromDialogAgentService {
  private readonly logger = getLogger(AiOrderInputExtractionFromDialogAgentService.name);

  constructor(private readonly langchainObservabilityService: LangchainObservabilityService) {
    this.logger.info('AiOrderExtractionFromDialogAgentService initialized');
  }

  async extractOrderInputForAiAgentTools(
    context: ISkilledAgentRunContext,
    llmConfig: LangchainInitModelConfigDoc,
    orderJsonSchema: string,
  ): Promise<Record<string, unknown> | null> {
    if (!orderJsonSchema) {
      return null;
    }

    const dialogContent = (context.conversationHistory || [])
      .map(msg => `${msg.role.toUpperCase()}: ${msg.messageContent}`)
      .join('\n\n');

    if (!dialogContent.trim()) {
      this.logger.debug('No conversation history available — skipping order extraction');
      return null;
    }

    try {
      const extractionRequest: OrderExtractionRequest = {
        dialog: { content: dialogContent },
        businessEntityName: context.businessEntity.name,
        businessIndustries: [...(context.businessEntity.primaryIndustry ? [context.businessEntity.primaryIndustry] : []), ...(context.businessEntity.secondaryIndustries ?? [])],
        currency: context.businessEntity.currency as string | undefined,
        timezone: context.businessEntity.timezone,
        orderJsonSchema,
      };

      const prompt = this.generateOrderExtractionPrompt(extractionRequest);
      this.logger.debug(`Generated extraction prompt with ${prompt.length} characters`);

      const llm = await initChatModel(llmConfig.model, {
        ...llmConfig.additionalConfig,
      });

      const structuredLlm = llm.withStructuredOutput(
        convertJsonSchemaToZod(JSON.parse(orderJsonSchema)),
        { method: "jsonSchema" },
      );

      // Create decoupled trace session + tracer
      const { session, tracer, traceId } = await this.langchainObservabilityService.createTraceSessionAndTracer({
        tenantId: context.tenantId,
        businessEntityId: context.assistant.businessEntityId,
        agentType: 'chat-assistant',
        agentDescription: LLMAgentId.AI_ORDER_INPUT_EXTRACTION,
        llmProvider: llmConfig.provider,
        llmModel: llmConfig.model,
        llmBaseUrl: llmConfig.baseUrl,
        llmSelectionStrategy: llmConfig.selectionStrategy,
        llmModelConfigCount: llmConfig.modelConfigs?.length,
        llmModelConfigId: llmConfig._modelConfigId,
        llmOverrideId: llmConfig._llmOverrideId,
        correlationConversationId: context.unifiedConversationId,
      });

      const inputContent = this.buildDialogInput(extractionRequest);

      const extractionResult = await structuredLlm.invoke([
        new SystemMessage(prompt),
        new HumanMessage({ content: inputContent }),
      ], { signal: context.abortSignal, callbacks: [tracer], runId: traceId });

      await this.langchainObservabilityService.updateTraceSession(traceId, { status: 'completed', endTime: Date.now() });
      return extractionResult as Record<string, unknown>;
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to extract order input from dialog: ${errMsg}`, error as Error);
      if (errMsg.includes('structured output') || errMsg.includes('schema validation')) {
        this.logger.warn('Returning low confidence extraction due to schema validation error');
        return {};
      }
      throw error;
    }
  }

  private generateOrderExtractionPrompt(request: OrderExtractionRequest): string {
    const now = new Date();

    return `<role>You are an expert data analyst specializing in extracting structured order parameters from customer-assistant conversations. Your task is to analyze dialogs between customers and assistants to identify and extract order parameters that match the business entity's OrderInput schema exactly.</role>

<task>Extract structured order parameters from customer-assistant dialog conversations. Analyze the entire conversation flow to identify all explicitly mentioned order details that match the provided OrderInput schema. Return only parameters that are clearly and directly stated in the dialog.</task>

<context>
Order extraction is used to convert natural language conversations into structured data for business operations. The extracted data must:
- Match the exact OrderInput schema structure
- Include only explicitly mentioned parameters
- Handle business-specific terminology and industry context
- Convert relative dates/times to specific values based on current date/time
- Maintain data integrity and accuracy for downstream processing
</context>

<company-information>
${request.businessEntityName ? `- **Company Name**: ${request.businessEntityName}` : ''}
${request.businessIndustries?.length ? `- **Industry**: ${request.businessIndustries.join(', ')}` : ''}
${request.currency ? `- **Currency**: ${request.currency}` : ''}
${request.timezone ? `- **Timezone**: ${request.timezone}` : ''}
</company-information>

<current-date-time>
${request.timezone ?
        `${now.toLocaleDateString('en-CA', { timeZone: request.timezone })} ${now.toLocaleTimeString('en-US', { timeZone: request.timezone })} (${request.timezone})` :
        `${now.toLocaleDateString('en-CA')} ${now.toLocaleTimeString('en-US')} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`
      }
</current-date-time>

<extraction-rules>
1. **ONLY EXTRACT EXPLICITLY MENTIONED PARAMETERS**: Include only parameters that are clearly and directly stated in the dialog. Do not infer, assume, or add parameters not present in the conversation.

2. **ALL PARAMETERS ARE OPTIONAL**: Never require parameters - extract only what is explicitly mentioned. Empty, null, or undefined values are acceptable.

3. **CONSERVATIVE APPROACH**: When in doubt, omit parameters rather than guessing. Incomplete extraction is preferable to incorrect assumptions.

4. **BUSINESS CONTEXT AWARENESS**: Consider industry-specific terminology and business context when interpreting mentions, but still extract only explicitly stated information.

5. **DIALOG ANALYSIS**: Carefully analyze the entire conversation flow, including clarifications and confirmations, to understand the complete order specification.

6. **EXTREME ACCURACY REQUIRED**: Match the OrderInput schema exactly. Follow all validation rules, enums, date/time formats precisely. Convert relative dates like 'tomorrow', 'next week', 'in 3 days' to specific dates using the current date/time.
</extraction-rules>

<output-requirements>
The extractedOrderInput must:
- Match the provided OrderInput JSON schema exactly
- Be valid according to all schema constraints and validations
- Include proper data types and enum values
- Handle date/time conversions accurately
- Maintain schema compliance for all nested structures
</output-requirements>

<quality-standards>
- **Accuracy First**: Correct extraction takes priority over completeness
- **Schema Compliance**: Output must validate against the provided schema
- **No Fabrication**: Never add information not present in the dialog
- **Explicit Only**: Only extract directly mentioned parameters
- **Context Aware**: Understand business terminology but don't assume
</quality-standards>

<example>
<dialog-input>
USER: I'd like to order 2 pizzas - one Margherita and one Pepperoni, for pickup at 7 PM tomorrow
ASSISTANT: Great! So you want 2 pizzas: one Margherita and one Pepperoni for pickup tomorrow at 7 PM. Would you like any sides or drinks?
USER: Just the pizzas please
ASSISTANT: Perfect! Your order is confirmed for pickup tomorrow at 7 PM.
</dialog-input>

<order-schema>
{
  "type": "object",
  "properties": {
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "type": {"type": "string", "enum": ["Pizza", "Side", "Drink"]},
          "name": {"type": "string"},
          "quantity": {"type": "number"}
        }
      }
    },
    "pickupTime": {"type": "string", "format": "date-time"},
    "specialInstructions": {"type": "string"}
  }
}
</order-schema>

<expected-output>
{
  "items": [
    {"type": "Pizza", "name": "Margherita", "quantity": 1},
    {"type": "Pizza", "name": "Pepperoni", "quantity": 1}
  ],
  "pickupTime": "2024-01-19T19:00:00.000Z"
}
</expected-output>
</example>

<constraints>
- **CRITICAL: Extract only explicitly mentioned parameters**
- Never infer or assume values not present in the dialog
- Convert relative dates/times to absolute values using current date/time
- Maintain exact schema compliance
- Handle business-specific terminology appropriately
- Return empty object if no parameters are explicitly mentioned
- Prioritize accuracy over completeness
- Validate all extracted data against schema constraints
</constraints>

<output-format>
Return only the extractedOrderInput object that matches the OrderInput schema exactly. No additional text, explanations, or wrapper objects.
</output-format>`;
  }

  private buildDialogInput(request: OrderExtractionRequest): string {
    const dialogText = `## Dialog to analyze:\n${request.dialog.content}\n`;

    const schemaText = `## OrderInput Schema to match:\n${JSON.stringify(JSON.parse(request.orderJsonSchema), null, 2)}`;

    return `${dialogText}\n\n${schemaText}\n\nIn response message return extracted parameters for this schema.`;
  }
}
