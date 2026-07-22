import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId, UUID } from 'mongodb';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { initChatModel } from 'langchain/chat_models/universal';
import { createMongoDBLangChainTracer } from '../../../../services/observability/langchain-observability.service.js';
import { ObservabilityStorage } from '../../../../storage/observability-storage.js';
import { BusinessEntityDoc } from '../../../../collections/businesses.collections.js';

import { LLMAgentId } from '../../../../schemas/enums.schema.js';
import { cleaningServicesExample } from '../executables-examples.js';
import { LangchainInitModelConfigDoc } from '../../../../collections/byok.collections.js';

export interface SchedulingTransformationFunctionGenerationRequest {
  factsAboutBusiness: string;
  offeringsTsSchema: string;
  orderTsSchema: string;
  feedback?: string;
  businessEntity: BusinessEntityDoc;
}

export interface GeneratedSchedulingTransformationFunction {
  code: string;
}

@injectable()
export class AiSchedulingTransformationFunctionGenerationAgentService {
  private readonly logger = getLogger(AiSchedulingTransformationFunctionGenerationAgentService.name);

  constructor(
    private readonly observabilityStorage: ObservabilityStorage,
  ) { }

  async generateTransformationFunction(request: SchedulingTransformationFunctionGenerationRequest, llmConfig: LangchainInitModelConfigDoc, businessEntityId: ObjectId, tenantId: ObjectId, buildId?: ObjectId): Promise<GeneratedSchedulingTransformationFunction> {
    this.logger.info(`Generating scheduling transformation function`);

    try {
      // Generate the prompt using the embedded template
      const prompt = this.generatePrompt(request);

      this.logger.debug(`Prompt generated: system prompt ${prompt.systemPrompt.length} characters, user message ${prompt.userMessage.length} characters`);

      // Create LLM instance directly using initChatModel
      const llm = await initChatModel(llmConfig.model, {
        ...llmConfig.additionalConfig,
      });

      const traceId = new UUID().toString();
      const tracer = createMongoDBLangChainTracer(traceId, this.observabilityStorage, {
        tenantId,
        businessEntityId,
        agentType: LLMAgentId.AI_SCHEDULING_TRANSFORMATION,
        agentDescription: 'Scheduling Transformation Function Generation',
      });

      // Generate the TypeScript function
      const result = await llm.invoke([
        new SystemMessage(prompt.systemPrompt),
        new HumanMessage(prompt.userMessage)
      ], { callbacks: [tracer], runId: traceId });

      const generatedCode = (result.content as string).replace(/^\s*```typescript\s*|\s*```\s*$/g, '').replace("import { z } from 'zod';", '').trim();
      this.logger.info(`Successfully generated scheduling transformation function code (${generatedCode.length} characters)`);

      return {
        code: generatedCode,
      };
    } catch (error) {
      this.logger.error(`Failed to generate scheduling transformation function: ${error instanceof Error ? error.message : String(error)}`, error as Error);
      throw error;
    }
  }

  private generatePrompt(request: SchedulingTransformationFunctionGenerationRequest): { systemPrompt: string; userMessage: string } {
    const systemPrompt = `<role>You are an expert TypeScript developer specializing in generating scheduling transformation functions that convert customer order inputs into Google Calendar checkAvailability compatible arguments, while validating required parameters.</role>

<task>Generate a TypeScript function that transforms scheduling parameters from OrderInput into checkAvailability compatible arguments (timeMin and timeMax in ISO format).

Requirements:
- Function signature: function transformToCheckAvailability(order: OrderInput): SchedulingTransformationResult
- Use the provided offerings schema to understand available offerings and their scheduling requirements
- Use the provided order schema to understand the OrderInput structure and extract scheduling parameters
- ALL parameters in OrderInput are optional. The function MUST validate that required scheduling parameters for the specific business are present.
- If required parameters are missing or invalid, return comprehensive error messages.
- Convert customer-provided parameters (dates, time slots, etc.) to ISO formatted timeMin and timeMax strings
- Add default times when needed (e.g., check-in/check-out times for homestays)
- Use business rules and context to determine appropriate time boundaries
- Return SchedulingTransformationResult with params (if valid), errors (if invalid), and validationBacktrace
- The function MUST NOT call any external services (no DB, no API calls). It should be pure transformation logic.
- Handle edge cases gracefully (e.g., missing data, invalid formats)
- Build a comprehensive validationBacktrace that tracks all transformation steps, field checks, and error conditions</task>

<return-schema-object>
interface SchedulingTransformationResult {
  params?: CheckAvailabilityParams; // Transformation result if successful
  errors?: SchedulingTransformationError[]; // List of errors if validation failed
  validationBacktrace?: ValidationBacktraceStep; // Detailed steps of the process
}

interface CheckAvailabilityParams {
  timeMin: string; // ISO 8601 format (e.g., "2024-12-25T15:00:00Z")
  timeMax: string; // ISO 8601 format (e.g., "2024-12-27T11:00:00Z")
}

interface SchedulingTransformationError {
  code: string; // Error code (e.g., "MISSING_REQUIRED_FIELD", "INVALID_FORMAT")
  message: string; // Human-readable error message
  path?: string; // Path to the field that caused the error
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

**Generated Scheduling Transformation Function:**
${cleaningServicesExample.schedulingTransformationFunction}
</example>

<constraints>
- Use const for fixed values (default times, timezone, time slot mappings, etc.)
- Always output ISO 8601 formatted strings for timeMin and timeMax
- Include input validation for all relevant fields; handle optionality of OrderInput fields
- Use descriptive variable names
- Handle all edge cases mentioned in the business description
- Return SchedulingTransformationResult object with detailed breakdown
- Use proper type checking and null/undefined handling
- Build comprehensive validationBacktrace with hierarchical subTasks
- Record all transformation steps, field checks, and error conditions in backtrace
- Include descriptive operation names and explanations for each backtrace step
- Ensure backtrace captures both successful transformations and failures
- Use consistent operation naming conventions (snake_case for operations)
</constraints>

<output-format>
Generate the complete TypeScript function only, no additional text or explanations.
Do not return OrderInput, SchedulingTransformationResult, or other interface definitions.
</output-format>`;

    const userMessage = `<scheduling-rules-in-natural-language>${request.factsAboutBusiness}</scheduling-rules-in-natural-language>

${request.feedback ? `<user-feedback>
${request.feedback}
</user-feedback>` : ''}

<order-ts-types>${request.orderTsSchema}</order-ts-types>

Start next message with the function definition:
function transformToCheckAvailability(order: OrderInput): SchedulingTransformationResult {`;

    return { systemPrompt, userMessage };
  }
}
