import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId, UUID } from 'mongodb';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { initChatModel } from 'langchain/chat_models/universal';
import { LangchainObservabilityService } from '../../../../services/observability/langchain-observability.service.js';
import { BusinessEntityDoc } from '../../../../collections/businesses.collections.js';
import type { LangchainObservabilityContext } from '../../../../collections/observability.collections.js';
import { LLMAgentId } from '../../../../schemas/enums.schema.js';
import type { RouteActionConfig } from '../../../../schemas/assistants/sales-assistant-pipeline-steps.schema.js';
import { LangchainInitModelConfigDoc } from '../../../../collections/byok.collections.js';

export interface DeterministicRouterFunctionGenerationRequest {
  content: string;
  instructionId: string;
  routeActions: RouteActionConfig[];
  factsAboutBusiness: string;
  orderTsSchema: string;
  businessEntity: BusinessEntityDoc;
  feedback?: string;
}

export interface GeneratedRouterFunction {
  code: string;
}

const GENERATED_FUNCTION_NAME = 'route';

@injectable()
export class AiDeterministicRouterGenerationAgentService {
  private readonly logger = getLogger(AiDeterministicRouterGenerationAgentService.name);

  constructor(
    private readonly langchainObservabilityService: LangchainObservabilityService,
  ) { }

  async generateRouterFunction(request: DeterministicRouterFunctionGenerationRequest, llmConfig: LangchainInitModelConfigDoc, businessEntityId: ObjectId, tenantId: ObjectId, buildId?: ObjectId): Promise<GeneratedRouterFunction> {
    this.logger.info(`Generating deterministic router function for instruction: ${request.instructionId}`);

    try {
      const prompt = this.generatePerInstructionPrompt(request);

      this.logger.debug(`Prompt generated: system prompt ${prompt.systemPrompt.length} characters, user message ${prompt.userMessage.length} characters`);

      const llm = await initChatModel(llmConfig.model, {
        ...llmConfig.additionalConfig,
      });

      const langchainObservabilityContext: LangchainObservabilityContext = {
        _id: new ObjectId(),
        langchainRunId: new UUID().toString(),
        tenantId,
        businessEntityId,
        llmAgentId: LLMAgentId.AI_DETERMINISTIC_ROUTER_GENERATION,
        llmAgentDescription: 'Deterministic Router Generation',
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
      this.logger.info(`Successfully generated router function code (${generatedCode.length} characters)`);

      return {
        code: generatedCode,
      };
    } catch (error) {
      this.logger.error(`Failed to generate router function for instruction ${request.instructionId}: ${error instanceof Error ? error.message : String(error)}`, error as Error);
      throw error;
    }
  }

  private generatePerInstructionPrompt(request: DeterministicRouterFunctionGenerationRequest): { systemPrompt: string; userMessage: string } {
    const actionsJson = request.routeActions.length > 0
      ? JSON.stringify(request.routeActions, null, 2)
      : null;

    const hasPreconfiguredActions = request.routeActions.length > 0;

    const systemPrompt = `<role>You are an expert TypeScript developer specializing in deterministic router functions for AI sales assistants.
Your task is to generate a single route function from one business instruction.</role>

<task>Generate a TypeScript function with the following signature:

function ${GENERATED_FUNCTION_NAME}(ctx: RouterContext): RouterAction[]

The function receives a RouterContext object and returns an array of RouterAction objects.

RouterContext fields:
- ctx.order: Record<string, unknown> — structured order input parameters extracted from the conversation
- ctx.message: string — the raw customer message text
- ctx.state: Record<string, unknown> — full conversation state snapshot (customer flags, past data)
- ctx.business: { timezone?: string; name?: string; primaryIndustry?: string; secondaryIndustries?: string[]; customAttributes?: Record<string, unknown> } — business entity info
- ctx.contact?: { name?: string; email?: string; phone?: string; avatarUrl?: string; customAttributes?: Record<string, unknown>; channelIdentifiers?: { channel: string; identifier: string; username?: string }[] } — customer contact info from the messaging channel
- ctx.conversation?: { channel?: string; externalId?: string; lastInboundMessage?: { text?: string; createdAt?: Date }; lastOutboundMessage?: { text?: string; createdAt?: Date }; customAttributes?: Record<string, unknown> } — conversation metadata
- ctx.now: Date — current time (injected for determinism, use instead of new Date())

Use ctx.contact to build conditions based on customer identity:
- Check ctx.contact.name for VIP or known customers
- Check ctx.contact.email or ctx.contact.phone for contact-based routing
- Check ctx.contact.customAttributes for custom fields like loyalty tier, language preference, internal notes

Use ctx.conversation for channel-specific logic:
- Check ctx.conversation.channel to route differently per platform (e.g. telegram vs facebook)
- Check ctx.conversation.lastInboundMessage to reference the previous message context

Use ctx.business.customAttributes for business-wide settings:
- Check ctx.business.customAttributes for company-wide defaults (e.g. company_wide_discount, max_order_limit)
- These apply to all contacts and conversations by default

Custom attributes at all three levels are user-defined — the keys and values are set by the business owner. Your code should read them directly (e.g. ctx.contact.customAttributes?.allow_discounts) to build conditions.

${hasPreconfiguredActions
        ? `CRITICAL — Pre-configured route actions:
The actions to execute when the condition is true are PRE-CONFIGURED and listed below.
You MUST return these exact actions when the condition is met. DO NOT modify them.
When the condition is false, return [{ type: 'noop' }].`
        : `CRITICAL — Infer actions from instruction:
There are NO pre-configured actions. You MUST infer the appropriate actions from the instruction content.
Analyze the instruction carefully and determine what actions make sense:
- If the instruction says to send a message, use send_message
- If it mentions an attachment/file/image/document, use send_linked_attachments (this sends ALL linked attachments for this instruction)
- If it updates customer data, use update_state
- If it escalates to a human, use handover
- If it should skip the AI, use short_circuit
- If it does nothing when condition is not met, use noop
Return the actions that best match the instruction.`}

Available action types:

type RouterAction =
  | { type: 'send_message'; message: string }
  | { type: 'send_linked_attachments' }
  | { type: 'update_state'; key: string; value: unknown }
  | { type: 'handover'; reason: string }
  | { type: 'short_circuit' }
  | { type: 'noop' };

NOTE: send_linked_attachments does NOT take an attachmentId. The platform automatically sends ALL attachments linked to this instruction when this action is returned. Just return { type: 'send_linked_attachments' }.

Implementation requirements:
- Evaluate the condition described in the instruction
- ${hasPreconfiguredActions
        ? 'If the condition is true, return the EXACT pre-configured actions listed below'
        : 'If the condition is true, return the actions you inferred from the instruction'}
- If the condition is false, return [{ type: 'noop' }]
- The function can return send_message with a static message, send_linked_attachments, or both — independently for each case
- Use ctx.message to check for keywords in the customer's message
- Use ctx.order to check structured order data
- Use ctx.state to check customer flags and conversation state
- Use ctx.business.timezone for timezone-aware time checks
- Use ctx.contact to condition on customer identity (name, email, custom attributes)
- Use ctx.conversation to condition on channel type or conversation history
- Use ctx.now for current time instead of new Date()
- Use const for all fixed values
- Use descriptive variable names
- Handle all edge cases (null, undefined)
- Do NOT use external libraries or imports</task>

<return-type>
RouterAction[] — array of actions to execute
</return-type>

<constraints>
- Deterministic: no side effects outside returned actions
- No external API calls, no file system access
- Use string methods for text matching (includes, startsWith, toLowerCase)
- Use proper type casting for discriminated union types
- Use string literals for enum values instead of enum references
</constraints>

<output-format>
Generate the complete TypeScript function only, no additional text or explanations.
Do not include import statements or type definitions that are already provided.
</output-format>`;

    const userMessage = `<router-instruction>
${request.content}
</router-instruction>

${hasPreconfiguredActions
        ? `<pre-configured-actions>
These are the EXACT actions to return when the condition is true. DO NOT modify them.
${actionsJson}
</pre-configured-actions>`
        : `<note>No pre-configured actions provided. Infer the appropriate actions from the instruction above.</note>`
      }

${request.feedback ? `<user-feedback>
${request.feedback}
</user-feedback>` : ''}

<facts-about-business>
${request.factsAboutBusiness}
</facts-about-business>

<order-ts-types>
${request.orderTsSchema}
</order-ts-types>

Start next message with the function definition:
function ${GENERATED_FUNCTION_NAME}(ctx: RouterContext): RouterAction[] {`;

    return { systemPrompt, userMessage };
  }
}