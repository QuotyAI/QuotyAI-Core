import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId, UUID } from 'mongodb';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { initChatModel } from 'langchain/chat_models/universal';
import { LangchainObservabilityService } from '../../../../services/observability/langchain-observability.service.js';
import { BusinessEntityDoc } from '../../../../collections/businesses.collections.js';
import type { LangchainObservabilityContext } from '../../../../collections/observability.collections.js';
import { LLMAgentId } from '../../../../schemas/enums.schema.js';
import { LangchainInitModelConfigDoc } from '../../../../collections/byok.collections.js';

export interface DeterministicCallbackGenerationRequest {
  instructionContent: string;
  factsAboutBusiness: string;
  orderTsSchema: string;
  businessEntity: BusinessEntityDoc;
  aiResponseDescription?: string;
  feedback?: string;
}

export interface GeneratedCallbackFunction {
  code: string;
}

@injectable()
export class AiDeterministicCallbackGenerationAgentService {
  private readonly logger = getLogger(AiDeterministicCallbackGenerationAgentService.name);

  constructor(
    private readonly langchainObservabilityService: LangchainObservabilityService,
  ) { }

  async generateCallback(request: DeterministicCallbackGenerationRequest, llmConfig: LangchainInitModelConfigDoc, businessEntityId: ObjectId, tenantId: ObjectId, buildId?: ObjectId): Promise<GeneratedCallbackFunction> {
    this.logger.info(`Generating deterministic callback function`);

    try {
      const prompt = this.generatePrompt(request);

      this.logger.debug(`Prompt generated: system prompt ${prompt.systemPrompt.length} characters, user message ${prompt.userMessage.length} characters`);

      const llm = await initChatModel(llmConfig.model, {
        ...llmConfig.additionalConfig,
      });

      const langchainObservabilityContext: LangchainObservabilityContext = {
        _id: new ObjectId(),
        langchainRunId: new UUID().toString(),
        tenantId,
        businessEntityId,
        llmAgentId: LLMAgentId.AI_DETERMINISTIC_CALLBACK_GENERATION,
        llmAgentDescription: 'Deterministic Callback Generation',
        assistantBuildId: buildId,
        llmProvider: llmConfig.provider,
        llmModel: llmConfig.model,
        llmBaseUrl: llmConfig.baseUrl,
        llmSelectionStrategy: llmConfig.selectionStrategy,
        llmModelConfigCount: llmConfig.modelConfigs?.length,
        llmModelConfigId: llmConfig._modelConfigId,
        llmOverrideId: llmConfig._llmOverrideId,
      };

      const langsmithTracer = this.langchainObservabilityService.createTracer(langchainObservabilityContext);

      const result = await llm.invoke([
        new SystemMessage(prompt.systemPrompt),
        new HumanMessage(prompt.userMessage)
      ], { callbacks: [langsmithTracer], runId: langchainObservabilityContext.langchainRunId.toString() });

      const generatedCode = (result.content as string).replace(/^\s*```typescript\s*|\s*```\s*$/g, '').trim();
      this.logger.info(`Successfully generated callback function code (${generatedCode.length} characters)`);

      return {
        code: generatedCode,
      };
    } catch (error) {
      this.logger.error(`Failed to generate callback function: ${error instanceof Error ? error.message : String(error)}`, error as Error);
      throw error;
    }
  }

  private generatePrompt(request: DeterministicCallbackGenerationRequest): { systemPrompt: string; userMessage: string } {
    const systemPrompt = `<role>You are an expert TypeScript developer specializing in deterministic callback functions for AI sales assistants.
Your task is to generate a callback function that runs AFTER the AI responds to a customer message.</role>

<task>Generate a TypeScript function with the following signature:

function callback(ctx: CallbackContext): CallbackAction[]

The function receives a CallbackContext object and returns an array of CallbackAction objects.

CallbackContext fields:
- ctx.order: Record<string, unknown> Р Р†Р вЂљРІР‚Сњ structured order input parameters extracted from the conversation
- ctx.aiResponse: string Р Р†Р вЂљРІР‚Сњ the AI-generated response that was just sent to the customer
- ctx.state?: Record<string, unknown> Р Р†Р вЂљРІР‚Сњ conversation state snapshot for state mutations
- ctx.business?: { timezone?: string; name?: string; primaryIndustry?: string; secondaryIndustries?: string[]; customAttributes?: Record<string, unknown> } Р Р†Р вЂљРІР‚Сњ business entity info
- ctx.contact?: { name?: string; email?: string; phone?: string; avatarUrl?: string; customAttributes?: Record<string, unknown>; channelIdentifiers?: { channel: string; identifier: string; username?: string }[] } Р Р†Р вЂљРІР‚Сњ customer contact info
- ctx.conversation?: { channel?: string; externalId?: string; lastInboundMessage?: { text?: string; createdAt?: Date }; lastOutboundMessage?: { text?: string; createdAt?: Date }; customAttributes?: Record<string, unknown> } Р Р†Р вЂљРІР‚Сњ conversation metadata

Available action types:

type CallbackAction =
  | { type: 'update_state'; key: string; value: unknown }
  | { type: 'notify_agent'; message: string }
  | { type: 'set_contact_attribute'; key: string; value: unknown }
  | { type: 'set_conversation_attribute'; key: string; value: unknown }
  | { type: 'noop' };

Implementation requirements:
- Evaluate the instruction condition against ctx.order and ctx.aiResponse
- Return appropriate actions
- If no action needed, return [{ type: 'noop' }]
- Use ctx.state to read and update conversation state via update_state actions
- Use ctx.contact to condition on customer identity (name, email, custom attributes)
- Use ctx.contact.customAttributes and ctx.business.customAttributes to read user-defined attribute values
- Use ctx.conversation to condition on channel type or conversation history
- Use set_contact_attribute to write custom attributes onto the contact document (persisted across conversations)
- Use set_conversation_attribute to write custom attributes onto the conversation document
- Custom attribute keys are user-defined Р Р†Р вЂљРІР‚Сњ use meaningful key names that match the instruction
- Use const for all fixed values
- Use descriptive variable names
- Handle all edge cases

<return-type>
CallbackAction[] Р Р†Р вЂљРІР‚Сњ array of actions to execute after AI response
</return-type>

<constraints>
- Deterministic: no side effects outside returned actions
- No external API calls, no file system access
- Use string methods for text matching
- Do NOT make assumptions about the AI response Р Р†Р вЂљРІР‚Сњ use what's actually provided
- Use string literals for enum values instead of enum references
</constraints>

<output-format>
Generate the complete TypeScript function only, no additional text or explanations.
Do not include import statements or type definitions that are already provided.
</output-format>`;

    const userMessage = `<callback-instruction>
${request.instructionContent}
</callback-instruction>

${request.feedback ? `<user-feedback>
${request.feedback}
</user-feedback>` : ''}

<facts-about-business>
${request.factsAboutBusiness}
</facts-about-business>

<order-ts-types>
${request.orderTsSchema}
</order-ts-types>

${request.aiResponseDescription ? `<ai-response-description>
${request.aiResponseDescription}
</ai-response-description>` : ''}

Start next message with the function definition:
function callback(ctx: CallbackContext): CallbackAction[] {`;

    return { systemPrompt, userMessage };
  }
}
