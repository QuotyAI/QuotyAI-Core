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

export interface InstructionToolGenerationRequest {
  instructionContent: string;
  factsAboutBusiness: string;
  orderTsSchema: string;
  businessEntity: BusinessEntityDoc;
  feedback?: string;
}

export interface GeneratedInstructionTool {
  code: string;
  jsonSchema: string;
  tsSchema: string;
  name: string;
  description: string;
}

@injectable()
export class AiInstructionToolFunctionGenerationAgentService {
  private readonly logger = getLogger(AiInstructionToolFunctionGenerationAgentService.name);

  constructor(
    private readonly langchainObservabilityService: LangchainObservabilityService,
  ) { }

  async generateTool(request: InstructionToolGenerationRequest, llmConfig: LangchainInitModelConfigDoc, businessEntityId: ObjectId, tenantId: ObjectId, buildId?: ObjectId): Promise<GeneratedInstructionTool> {
    this.logger.info(`Generating instruction tool function`);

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
        llmAgentId: LLMAgentId.AI_INSTRUCTION_TOOL_FUNCTION_GENERATION,
        llmAgentDescription: 'Instruction Tool Function Generation',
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

      const content = (result.content as string).trim();
      const parsed = this.parseGeneratedTool(content);
      this.logger.info(`Successfully generated instruction tool: ${parsed.name} (${parsed.code.length} characters)`);

      return parsed;
    } catch (error) {
      this.logger.error(`Failed to generate instruction tool: ${error instanceof Error ? error.message : String(error)}`, error as Error);
      throw error;
    }
  }

  private parseGeneratedTool(content: string): GeneratedInstructionTool {
    const codeMatch = content.match(/```typescript\n([\s\S]*?)```/);
    const jsonSchemaMatch = content.match(/```json\n([\s\S]*?)```/);
    const nameMatch = content.match(/<name>([\s\S]*?)<\/name>/);
    const descriptionMatch = content.match(/<description>([\s\S]*?)<\/description>/);

    const code = codeMatch ? codeMatch[1].trim() : content.replace(/^\s*```typescript\s*|\s*```\s*$/g, '').trim();
    const jsonSchema = jsonSchemaMatch ? jsonSchemaMatch[1].trim() : '{}';
    const name = nameMatch ? nameMatch[1].trim() : 'executeInstruction';
    const description = descriptionMatch ? descriptionMatch[1].trim() : '';

    return {
      code,
      jsonSchema,
      tsSchema: jsonSchema,
      name,
      description,
    };
  }

  private generatePrompt(request: InstructionToolGenerationRequest): { systemPrompt: string; userMessage: string } {
    const systemPrompt = `<role>You are an expert TypeScript developer specializing in generating tool functions with JSON schemas for AI sales assistants.
Your task is to generate a complete tool function that the AI can call during a conversation.</role>

<task>Generate a tool with the following components:

1. A TypeScript function that implements the tool logic
2. A JSON schema describing the tool's input parameters
3. A tool name (camelCase, descriptive)
4. A brief description of what the tool does

The function receives an input object matching the JSON schema and returns the result.

Implementation requirements:
- Function must be deterministic Р Р†Р вЂљРІР‚Сњ same input always produces same output
- No external API calls, no file system access, no side effects
- Use const for all fixed values
- Use descriptive variable names
- Handle all edge cases mentioned in the instruction
- Return meaningful results, throw descriptive errors for invalid inputs

Output format:

\`\`\`typescript
function myToolName(input: ToolInput): ToolOutput {
  // implementation
}
\`\`\`

\`\`\`json
{
  "type": "object",
  "properties": {
    // JSON Schema describing input
  },
  "required": []
}
\`\`\`

<name>toolName</name>
<description>Brief description of what this tool does</description></task>

<constraints>
- Deterministic: no side effects outside returned result
- No external API calls, no file system access, no network
- Use string methods for text matching
- Use string literals for enum values instead of enum references
- Function name should be descriptive and camelCase
- Include input validation in the function
</constraints>

<output-format>
Return the TypeScript function, JSON schema, name, and description using the format shown above.
</output-format>`;

    const userMessage = `<tool-instruction>
${request.instructionContent}
</tool-instruction>

${request.feedback ? `<user-feedback>
${request.feedback}
</user-feedback>` : ''}

<facts-about-business>
${request.factsAboutBusiness}
</facts-about-business>

<order-ts-types>
${request.orderTsSchema}
</order-ts-types>`;

    return { systemPrompt, userMessage };
  }
}
