import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId, UUID } from 'mongodb';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { initChatModel } from 'langchain/chat_models/universal';
import { LangchainObservabilityService } from '../../../../services/observability/langchain-observability.service.js';
import type { LangchainObservabilityContext } from '../../../../collections/observability.collections.js';
import { LLMAgentId } from '../../../../schemas/enums.schema.js';
import { BusinessEntity } from '../../../../schemas/businesses/business-entities.schema.js';
import { LangchainInitModelConfigDoc } from '../../../../collections/byok.collections.js';

export interface OrderJsonSchemaGenerationRequest {
  factsAboutBusiness: string;
  feedback?: string;
  businessEntity?: BusinessEntity;
  offeringsJsonSchema?: string;
}

export interface GeneratedOrderJsonSchema {
  code: string;
}

/**
 * AI-powered service for generating production-grade JSON Schema definitions
 * from natural language descriptions of order and business rules.
 */
@injectable()
export class AiOrderJsonSchemaGenerationAgentService {
  private readonly logger = getLogger(AiOrderJsonSchemaGenerationAgentService.name);

  constructor(
    private readonly observabilityService: LangchainObservabilityService,
  ) { }

  async generateJsonSchema(request: OrderJsonSchemaGenerationRequest, llmConfig: LangchainInitModelConfigDoc, businessEntityId: ObjectId, tenantId: ObjectId, buildId?: ObjectId): Promise<GeneratedOrderJsonSchema> {
    this.logger.info(`Generating JSON schema for order rules`);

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
        llmAgentId: LLMAgentId.AI_ORDER_JSON_SCHEMA_GENERATION,
        llmAgentDescription: 'Order Schema Generation',
        assistantBuildId: buildId,
        llmProvider: llmConfig.provider,
        llmModel: llmConfig.model,
        llmBaseUrl: llmConfig.baseUrl,
        llmSelectionStrategy: llmConfig.selectionStrategy,
        llmModelConfigCount: llmConfig.modelConfigs?.length,
        llmModelConfigId: llmConfig._modelConfigId,
        llmOverrideId: llmConfig._llmOverrideId,
      };

      const langsmithTracer = this.observabilityService.createTracer(langchainObservabilityContext);
      const result = await llm.invoke([
        new SystemMessage(prompt.systemPrompt),
        new HumanMessage(prompt.userMessage)
      ], { callbacks: [langsmithTracer], runId: langchainObservabilityContext.langchainRunId.toString() });

      // Clean up the response to ensure it's valid JSON
      let generatedCode = (result.content as string).trim();

      // Remove markdown code blocks if present
      generatedCode = generatedCode.replace(/^```[a-z]*\n/i, '').replace(/\n```$/i, '').trim();

      // Programmatically enforce the title "OrderInput" and inject offerings definitions
      try {
        const schema = JSON.parse(generatedCode);
        schema.title = 'OrderInput';

        // Inject offerings definitions into the local $defs
        if (request.offeringsJsonSchema) {
          try {
            const offeringsSchema = JSON.parse(request.offeringsJsonSchema);
            if (offeringsSchema.$defs) {
              if (!schema.$defs) schema.$defs = {};
              // Merge offerings definitions into the local $defs
              schema.$defs = { ...schema.$defs, ...offeringsSchema.$defs };
            }
          } catch (parseError) {
            const errMsg = parseError instanceof Error ? parseError.message : String(parseError);
            this.logger.warn(`Failed to parse offeringsJsonSchema for injection: ${errMsg}`);
          }
        }

        if (!schema.properties) {
          schema.properties = {};
        }
        schema.properties.orderInputInNaturalLanguage = {
          type: 'string',
          title: 'Parameters in Natural Language',
          description: 'Input parameters in natural language',
        };

        // All parameters must be optional; another function will check requirements

        generatedCode = JSON.stringify(schema, null, 2);
      } catch (parseError) {
        const errMsg = parseError instanceof Error ? parseError.message : String(parseError);
        this.logger.error(`Failed to parse/modify JSON schema: ${errMsg}`, parseError as Error);
      }

      this.logger.info(`Successfully generated JSON schema (${generatedCode.length} characters)`);

      return {
        code: generatedCode,
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to generate JSON schema: ${errMsg}`, error as Error);
      throw error;
    }
  }

  private generatePrompt(request: OrderJsonSchemaGenerationRequest): { systemPrompt: string; userMessage: string } {
    const { factsAboutBusiness: inputMessage, feedback, offeringsJsonSchema } = request;

    const systemPrompt = `You are a Senior Solutions Architect and Expert JSON Schema Engineer. Your specialty is translating complex business offerings and natural language descriptions into precise, machine-readable schemas for complete customer orders.

Your task is to generate a comprehensive JSON Schema (Draft 2020-12) that defines the structure of customer order input fields Р Р†Р вЂљРІР‚Сњ what a customer needs to provide when placing an order.

Include the following types of fields ONLY when relevant and explicitly supported by the business facts:
1. Order item selections Р Р†Р вЂљРІР‚Сњ references to offerings schema definitions using $ref
2. Quantity and sizing inputs Р Р†Р вЂљРІР‚Сњ for items that need counts, sizes, or durations
3. Scheduling parameters Р Р†Р вЂљРІР‚Сњ dates, times, or recurring patterns for bookings
4. Contact and delivery information Р Р†Р вЂљРІР‚Сњ name, phone, address, special instructions
5. Any additional questions Р Р†Р вЂљРІР‚Сњ business-specific inputs (e.g., pet info, access instructions)

Output Format (STRICT Р Р†Р вЂљРІР‚Сњ do not deviate):
- Valid JSON Schema object with title "OrderInput"
- root type: "object"
- Every property MUST have "title" and "description" fields
- Use camelCase for all property names
- Do NOT include "required" array Р Р†Р вЂљРІР‚Сњ all properties are optional
- Do NOT include validation keywords: minimum, maximum, pattern, minLength, maxLength
- Do NOT include "default" keyword Р Р†Р вЂљРІР‚Сњ use description to indicate defaults
- Do NOT include "const" keyword Р Р†Р вЂљРІР‚Сњ use enums instead
- Do NOT include "uniqueItems" keyword
- Do NOT include currency, pricing formulas, or monetary values as fields
- Enum values and keys MUST NOT start with a number
- Avoid deep nesting Р Р†Р вЂљРІР‚Сњ prefer flat $ref structures
- Do NOT include orderInputInNaturalLanguage (it is auto-added by the system)

The offerings schema definitions (\$defs) are available for reference. Use "\$ref" to link to them.
Use "allOf" to combine an offering item with additional order-specific fields like quantity.`;

    const userMessage = `<facts_about_business>
${inputMessage}
</facts_about_business>

${offeringsJsonSchema ? `<offerings_schema_reference>
The following JSON Schema defines the business offerings. Use it to reference item structures:
${offeringsJsonSchema}
</offerings_schema_reference>` : ''}

${request.businessEntity?.primaryIndustry ? `<business_entity_context>
The generated order schema MUST be highly specific and tailored to this primary industry: ${request.businessEntity.primaryIndustry}${request.businessEntity.secondaryIndustries?.length ? ` and secondary industries: ${request.businessEntity.secondaryIndustries.join(', ')}` : ''}.
</business_entity_context>` : ''}

${feedback ? `
<improvement_feedback>
${feedback}
</improvement_feedback>` : ''}`;

    return { systemPrompt, userMessage };
  }
}
