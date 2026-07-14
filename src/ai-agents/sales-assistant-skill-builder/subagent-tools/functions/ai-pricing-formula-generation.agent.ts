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


export interface PricingFormulaGenerationRequest {
  factsAboutBusiness: string;
  offeringsTsSchema: string;
  orderTsSchema: string;
  feedback?: string;
  businessEntity: BusinessEntityDoc;
}

export interface GeneratedFunction {
  code: string;
}

@injectable()
export class AiPricingFormulaGenerationAgentService {
  private readonly logger = getLogger(AiPricingFormulaGenerationAgentService.name);

  constructor(
    private readonly observabilityService: LangchainObservabilityService,
  ) { }

  async generatePricingFormula(request: PricingFormulaGenerationRequest, llmConfig: LangchainInitModelConfigDoc, businessEntityId: ObjectId, tenantId: ObjectId, buildId?: ObjectId): Promise<GeneratedFunction> {
    this.logger.info(`Generating pricing function`);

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
        llmAgentId: LLMAgentId.AI_PRICING_FORMULA_GENERATION,
        llmAgentDescription: 'Pricing Formula Generation',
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
      this.logger.info(`Successfully generated pricing function code (${generatedCode.length} characters)`);

      return {
        code: generatedCode,
      };
    } catch (error) {
      this.logger.error(`Failed to generate pricing function: ${error instanceof Error ? error.message : String(error)}`, error as Error);
      throw error;
    }
  }

  private generatePrompt(request: PricingFormulaGenerationRequest): { systemPrompt: string; userMessage: string } {
    const systemPrompt = `<role>You are an expert TypeScript developer specializing in pricing calculation functions.
Your task is to generate clean, efficient, and deterministic TypeScript functions from natural language pricing descriptions.</role>

  <task>Generate a TypeScript function that implements the pricing logic described below. 
  
  Exclusions (Handle elsewhere):
  - Do NOT check contact information or communication preferences.
  - Do NOT check for scheduling availability or calendar conflicts.
  - These are assumed to be handled by the Contact and Scheduling Agents.

  Inclusions (Handle HERE):
  - Service Combinations: Validate if the selected offerings can be sold together (e.g., "Deep cleaning cannot be combined with Express Refresh").
  - Administrative Constraints: Enforce limits on quantities, duration, or usage (e.g., "Max 8 hours for a single day", "Minimum 10 visits for weekly plan").
  - Pricing Tiers & Formulas: Calculate costs based on quantities, duration, or area.
  - Discounts & Bulk Rates: Handle volume-based pricing or specific service discounts.
  - Surcharges & Fees: Calculate processing fees, platform fees, or service-specific surcharges.
  - Taxes: Apply correct tax rates based on subtotal thresholds.
  - Pricing-Specific Constraints: Enforce rules that depend on the calculated subtotal (e.g., "Minimum quote amount is $X").

  Implementation Requirements:
  - Use constant function signature: function quoteOrder(order: OrderInput): QuoteResult
  - Input: Accept an OrderInput parameter matching the provided order schema structure.
  - Logic: Use the provided offerings schema to understand available items.
  - Backtrace: Build a comprehensive pricingCalculationBacktrace that tracks all mathematical operations, formula applications, and line-item derivations.
  - Audit Trail: Ensure the backtrace provides a complete audit trail of the price derivation process.</task>

  <return-schema-object>
  interface QuoteResult {
    total?: number; // Final total price including taxes and fees
    pricingCalculationBacktrace?: BacktraceCalculationStep; // Detailed steps of the pricing calculation
    errors?: QuoteError[]; // List of error messages if any issues occurred during pricing
  }

  interface QuoteError {
    code: string; // Error code representing the type of error
    message: string; // Description of the error encountered during pricing
  }

  interface BacktraceCalculationStep {
    operation: string;
    description: string;
    subTasks?: BacktraceCalculationStep[];
  }

  enum QuoteErrorCode {
    INCORRECT_INPUT_VALUE = 'INCORRECT_INPUT_VALUE',      // Invalid input data: missing required fields, incorrect data types, out-of-range values, unknown service options, or input that doesn't match the expected schema
    QUOTATION_RULE_VIOLATION = 'QUOTATION_RULE_VIOLATION' // Business rule violation: minimum requirements not met, forbidden service combinations, insufficient commitments, or other constraints preventing valid quotation
  }
  </return-schema-object>

  <example>
**Input (Eco-Friendly Cleaning Facts):**
${cleaningServicesExample.factsAboutBusiness}

**Order Types:**
${cleaningServicesExample.orderTsSchema}

**Generated Pricing Formula:**
${cleaningServicesExample.pricingFormula}
  </example>

  <constraints>
  - Use const for all fixed values
  - Include input validation
  - Use descriptive variable names
  - Handle all edge cases mentioned in the description
  - Return number or throw Error with descriptive message
  - Function name should be descriptive and camelCase
  - Accept OrderInput parameter that matches the schema structure
  - Return QuoteResult object with detailed breakdown
  - Use proper type casting for discriminated union types
  - Include proper error handling for unknown enum values
  - Calculate totals for multiple services in the order
  - Use string literals for enum values instead of enum references
  - Use string concatenation for error messages instead of template literals
  - Build comprehensive pricingCalculationBacktrace with hierarchical subTasks
  - Record all validation steps, calculation operations, and error conditions in backtrace
  - Include descriptive operation names and explanations for each backtrace step
  - Ensure backtrace captures both successful calculations and validation failures
  - Use consistent operation naming conventions (snake_case for operations)
  - Include calculation formulas and values in backtrace descriptions
  - Track error conditions separately from successful operations in backtrace
  </constraints>

  <output-format>
  Generate the complete TypeScript function only, no additional text or explanations.
  Do not return OrderInput or QuoteResult definitions.
  </output-format>`;

    const userMessage = `<pricing-rules-in-natural-language>${request.factsAboutBusiness}</pricing-rules-in-natural-language>

  ${request.feedback ? `<user-feedback>
  ${request.feedback}
  </user-feedback>` : ''}
  
  <order-ts-types>${request.orderTsSchema}</order-ts-types>

  Start next message with the function definition:
  function quoteOrder(order: OrderInput): QuoteResult {`;

    return { systemPrompt, userMessage };
  }
}
