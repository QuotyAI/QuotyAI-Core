import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId, UUID } from 'mongodb';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { initChatModel } from 'langchain/chat_models/universal';
import { LangchainObservabilityService } from '../../../../services/observability/langchain-observability.service.js';
import { BusinessEntityDoc } from '../../../../collections/businesses.collections.js';
import type { LangchainObservabilityContext } from '../../../../collections/observability.collections.js';
import { LLMAgentId } from '../../../../schemas/enums.schema.js';
import { cleaningServicesExample } from '../executables-examples.js';
import { LangchainInitModelConfigDoc } from '../../../../collections/byok.collections.js';


export interface OrderParameterValidationGenerationRequest {
  factsAboutBusiness: string;
  offeringsTsSchema: string;
  orderTsSchema: string;
  feedback?: string;
  businessEntity: BusinessEntityDoc;
}

export interface GeneratedValidationFunction {
  code: string;
}

@injectable()
export class AiOrderParameterValidationGenerationAgentService {
  private readonly logger = getLogger(AiOrderParameterValidationGenerationAgentService.name);

  constructor(
    private readonly observabilityService: LangchainObservabilityService,
  ) { }

  async generateValidationFunction(request: OrderParameterValidationGenerationRequest, llmConfig: LangchainInitModelConfigDoc, businessEntityId: ObjectId, tenantId: ObjectId, buildId?: ObjectId): Promise<GeneratedValidationFunction> {
    this.logger.info(`Generating order parameter validation function`);

    try {
      // Generate the prompt using the embedded template
      const prompt = this.generatePrompt(request);

      this.logger.debug(`Prompt generated: system prompt ${prompt.systemPrompt.length} characters, user message ${prompt.userMessage.length} characters`);

      // Create LLM instance directly using initChatModel
      const llm = await initChatModel(llmConfig.model, {
        ...llmConfig.additionalConfig,
      });

      const langchainObservabilityContext: LangchainObservabilityContext = {
        _id: new ObjectId(),
        langchainRunId: new UUID().toString(),
        tenantId,
        businessEntityId,
        llmAgentId: LLMAgentId.AI_ORDER_VALIDATION_GENERATION,
        llmAgentDescription: 'Order Validation Function Generation',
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

      // Generate the TypeScript function
      const result = await llm.invoke([
        new SystemMessage(prompt.systemPrompt),
        new HumanMessage(prompt.userMessage)
      ], { callbacks: [langsmithTracer], runId: langchainObservabilityContext.langchainRunId.toString() });

      const generatedCode = (result.content as string).replace(/^\s*```typescript\s*|\s*```\s*$/g, '').replace("import { z } from 'zod';", '').trim();
      this.logger.info(`Successfully generated order parameter validation function code (${generatedCode.length} characters)`);

      return {
        code: generatedCode,
      };
    } catch (error) {
      this.logger.error(`Failed to generate order parameter validation function: ${error instanceof Error ? error.message : String(error)}`, error as Error);
      throw error;
    }
  }

  private generatePrompt(request: OrderParameterValidationGenerationRequest): { systemPrompt: string; userMessage: string } {
    const systemPrompt = `<role>You are an expert TypeScript developer specializing in generating order parameter validation functions that check the completeness and validity of customer order inputs.</role>

<task>Generate a TypeScript function that validates order parameters for completeness, data types, service combinations, and administrative constraints (max hours, number of visits, etc.), excluding availability checks and final pricing calculations.

Requirements:
- Function signature: function validateOrder(order: OrderInput): OrderValidationResult
- Use the provided offerings schema to understand available offerings and their requirements
- Use the provided order schema to understand the OrderInput structure and validate fields
- Validate Service Combinations: Ensure selected offerings can be sold together based on business rules.
- Validate Administrative Constraints: Enforce limits on quantities, duration, or usage (e.g., "Max 12 hours", "Min 10 visits").
- Check for required fields based on selected offerings and business rules.
- Validate data types (string lengths, number ranges, date formats, etc.).
- Validate enum values and predefined options.
- Check for logical consistency (e.g., if service A is selected, field X is required).
- Return OrderValidationResult with validation status, errors, and detailed backtrace
- The function MUST NOT check availability (scheduling conflicts) or pricing-related parameters
- Handle edge cases gracefully (missing data, invalid formats)
- Build a comprehensive validationBacktrace that tracks all validation steps, field checks, and error conditions</task>

<return-schema-object>
interface OrderValidationResult {
  isValid: boolean; // True if all validations pass
  validationBacktrace?: ValidationBacktraceStep; // Detailed steps of the validation process
  errors: OrderValidationError[]; // List of validation errors if any issues occurred
}

interface OrderValidationError {
  code: string; // Error code representing the type of validation error
  message: string; // Description of the validation error
  path?: string; // Optional path to the field that failed validation
}

interface ValidationBacktraceStep {
  operation: string;
  description: string;
  subTasks?: ValidationBacktraceStep[];
}
</return-schema-object>

<example>
**Input (Eco-Friendly Cleaning Facts):**
${cleaningServicesExample.factsAboutBusiness}

**Order Types:**
${cleaningServicesExample.orderTsSchema}

**Generated Validation Function:**
${cleaningServicesExample.validationFunction}
</example>

<constraints>
- Use const for fixed values (regex patterns, limits, etc.)
- Include input validation for all relevant fields
- Use descriptive variable names
- Handle all edge cases mentioned in the business description
- Return OrderValidationResult object with detailed breakdown
- Use proper type checking and null/undefined handling
- Include proper error handling for unknown values
- Build comprehensive validationBacktrace with hierarchical subTasks
- Record all validation steps, field checks, and error conditions in backtrace
- Include descriptive operation names and explanations for each backtrace step
- Ensure backtrace captures both successful validations and validation failures
- Use consistent operation naming conventions (snake_case for operations)
- Include validation criteria and results in backtrace descriptions
- Track error conditions separately from successful operations in backtrace
</constraints>

<output-format>
Generate the complete TypeScript function only, no additional text or explanations.
Do not return OrderInput or ValidationResult definitions.
</output-format>`;

    const userMessage = `<validation-rules-in-natural-language>${request.factsAboutBusiness}</validation-rules-in-natural-language>

${request.feedback ? `<user-feedback>
${request.feedback}
</user-feedback>` : ''}

<order-ts-types>${request.orderTsSchema}</order-ts-types>

Start next message with the function definition:
function validateOrder(order: OrderInput): ValidationResult {`;

    return { systemPrompt, userMessage };
  }
}
