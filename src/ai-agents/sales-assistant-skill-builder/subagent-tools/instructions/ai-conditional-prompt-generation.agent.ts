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

export interface ConditionalPromptGenerationRequest {
  instructionContent: string;
  orderTsSchema: string;
  businessEntity: BusinessEntityDoc;
  feedback?: string;
}

export interface GeneratedConditionFunction {
  code: string;
}

@injectable()
export class AiConditionalPromptGenerationAgentService {
  private readonly logger = getLogger(AiConditionalPromptGenerationAgentService.name);

  constructor(
    private readonly langchainObservabilityService: LangchainObservabilityService,
  ) { }

  async generateCondition(request: ConditionalPromptGenerationRequest, llmConfig: LangchainInitModelConfigDoc, businessEntityId: ObjectId, tenantId: ObjectId, buildId?: ObjectId): Promise<GeneratedConditionFunction> {
    this.logger.info(`Generating conditional prompt condition function`);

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
        llmAgentId: LLMAgentId.AI_CONDITIONAL_PROMPT_GENERATION,
        llmAgentDescription: 'Conditional Prompt Generation',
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
      this.logger.info(`Successfully generated condition function code (${generatedCode.length} characters)`);

      return {
        code: generatedCode,
      };
    } catch (error) {
      this.logger.error(`Failed to generate condition function: ${error instanceof Error ? error.message : String(error)}`, error as Error);
      throw error;
    }
  }

  private generatePrompt(request: ConditionalPromptGenerationRequest): { systemPrompt: string; userMessage: string } {
    const systemPrompt = `<role>You are an expert TypeScript developer specializing in conditional logic functions for AI sales prompts.
Your task is to generate a shouldInclude function that determines whether a conditional instruction should be included in the AI's system prompt.</role>

<task>Generate a TypeScript function with the following signature:

function shouldInclude(ctx: ConditionContext): boolean

The function receives a ConditionContext object and returns true if the instruction should be included in the AI's system prompt.

ConditionContext fields:
- ctx.order: Record<string, unknown> РІР‚вЂќ structured order input parameters extracted from the conversation
- ctx.contact?: { name?: string; email?: string; phone?: string; avatarUrl?: string; customAttributes?: Record<string, unknown>; channelIdentifiers?: { channel: string; identifier: string; username?: string }[] } РІР‚вЂќ customer contact info from the messaging channel
- ctx.conversation?: { channel?: string; externalId?: string; lastInboundMessage?: { text?: string; createdAt?: Date }; lastOutboundMessage?: { text?: string; createdAt?: Date }; customAttributes?: Record<string, unknown> } РІР‚вЂќ conversation metadata
- ctx.state?: Record<string, unknown> РІР‚вЂќ conversation state snapshot (customer flags, past data)
- ctx.business?: { timezone?: string; name?: string; primaryIndustry?: string; secondaryIndustries?: string[]; customAttributes?: Record<string, unknown> } РІР‚вЂќ business entity info
- ctx.now: Date РІР‚вЂќ current time (injected for determinism, use instead of new Date())

Use ctx.contact to build conditions based on customer identity:
- Check ctx.contact.name for VIP or known customers
- Check ctx.contact.email or ctx.contact.phone for contact-based routing
- Check ctx.contact.customAttributes for custom fields like loyalty tier, language preference, internal notes

Use ctx.conversation for channel-specific logic:
- Check ctx.conversation.channel to condition differently per platform (e.g. telegram vs facebook)

Use ctx.business.customAttributes for business-wide conditions:
- Check ctx.business.customAttributes for company-wide defaults

Custom attributes at all three levels are user-defined РІР‚вЂќ your code should read them directly to build conditions.

Implementation requirements:
- Evaluate the condition described in the instruction
- Return true if the condition is met (instruction should be shown to AI)
- Return false if the condition is NOT met (instruction should be hidden from AI)
- Use ctx.order to check structured order data
- Use ctx.state to check customer flags and conversation state
- Use ctx.contact to condition on customer identity
- Use ctx.conversation to condition on channel type
- Use ctx.business.timezone for timezone-aware time checks
- Use ctx.business.customAttributes for business-wide attribute conditions
- Use ctx.now for current time instead of new Date()
- Use const for all fixed values
- Use descriptive variable names
- Handle all edge cases, fail closed (return false if uncertain)</task>

<return-type>
boolean РІР‚вЂќ true if instruction should be included in system prompt
</return-type>

<constraints>
- Deterministic: no side effects
- No external API calls, no file system access
- Fail closed: if the condition cannot be determined, return false
- Use string methods for text matching
- Use string literals for enum values instead of enum references
</constraints>

<output-format>
Generate the complete TypeScript function only, no additional text or explanations.
Do not include import statements or type definitions that are already provided.
</output-format>`;

    const userMessage = `<conditional-instruction>
${request.instructionContent}
</conditional-instruction>

${request.feedback ? `<user-feedback>
${request.feedback}
</user-feedback>` : ''}

<order-ts-types>
${request.orderTsSchema}
</order-ts-types>

Start next message with the function definition:
function shouldInclude(ctx: ConditionContext): boolean {`;

    return { systemPrompt, userMessage };
  }
}
