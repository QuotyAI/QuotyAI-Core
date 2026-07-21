/**
 * @deprecated This file contains legacy individual code generation subagents.
 * Use the unified `skill-code-generator` subagent from
 * `../subagents/skill-code-generator.ts` (wired in the deep agent factory).
 *
 * This file is kept for backward compatibility with external consumers
 * that import `buildSalesAssistantCodeGenerationSubagents` from the barrel export.
 */
import { tool } from 'langchain';
import { z } from 'zod';
import { getLogger } from '@logtape/logtape';
import type { SubAgent } from 'deepagents';
import { SalesAssistantLockedSkillResource, LOCKED_SKILL_NAMES, SkillNodeLoader } from '../../../schemas/enums.schema.js';
import { salesAssistantSkillResourcePath } from './shared.js';

const logger = getLogger(['ai-agents', 'sales-assistant-skill-builder', 'code-gen-subagents']);

function buildSkillFileReadTool(backend: { read: (path: string) => Promise<{ content?: string | Uint8Array; error?: string }> }) {
  return tool(
    async ({ filePath }: { filePath: string }) => {
      logger.info('read_skill_file "{filePath}"', { filePath });
      const result = await backend.read(filePath);
      if (result.error) {
        logger.warn('read_skill_file failed for "{filePath}": {error}', { filePath, error: result.error });
        return `Error: ${result.error}`;
      }
      return typeof result.content === 'string' ? result.content : '';
    },
    {
      name: 'read_skill_file',
      description: 'Read a file from the sales assistant skill filesystem. Returns file content as string.',
      schema: z.object({
        filePath: z.string().describe('Absolute path to the skill file (e.g. /pricing-rules/reference.md)'),
      }),
    },
  );
}

function buildSkillFileWriteTool(backend: { write: (path: string, content: string) => Promise<{ error?: string }> }) {
  return tool(
    async ({ filePath, content }: { filePath: string; content: string }) => {
      logger.info('write_skill_file "{filePath}"', { filePath });
      const result = await backend.write(filePath, content);
      if (result.error) {
        logger.warn('write_skill_file failed for "{filePath}": {error}', { filePath, error: result.error });
        return `Error: ${result.error}`;
      }
      return `Written to ${filePath}`;
    },
    {
      name: 'write_skill_file',
      description: 'Write content to a file in the sales assistant skill filesystem.',
      schema: z.object({
        filePath: z.string().describe('Absolute path to the skill file (e.g. /pricing-rules/scripts/function.js)'),
        content: z.string().describe('Content to write to the file'),
      }),
    },
  );
}

const OFFERINGS_SKILL = LOCKED_SKILL_NAMES[SkillNodeLoader.OFFERINGS_SCHEMA];
const ORDER_SKILL = LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA];
const PRICING_SKILL = LOCKED_SKILL_NAMES[SkillNodeLoader.PRICING_FORMULA];
const SCHEDULING_SKILL = LOCKED_SKILL_NAMES[SkillNodeLoader.SCHEDULING_FUNCTION];
const VALIDATION_SKILL = LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_VALIDATION_FUNCTION];

export function buildSalesAssistantCodeGenerationSubagents(backend: { read: (path: string) => Promise<{ content?: string | Uint8Array; error?: string }>; write: (path: string, content: string) => Promise<{ error?: string }> }): SubAgent[] {
  const readFileTool = buildSkillFileReadTool(backend) as never;
  const writeFileTool = buildSkillFileWriteTool(backend) as never;

  return [
    {
      name: 'sales-assistant-offerings-schema-generator',
      description: 'Generates the offerings JSON schema from the offerings reference.md. Use when the user adds or modifies products/services and the offerings schema needs regeneration.',
      systemPrompt: `You are a sales assistant offerings schema generator.

Your task is to generate a JSON Schema that defines the structure of products and services offered by a business.

## Input
Read the offerings reference file at ${salesAssistantSkillResourcePath(OFFERINGS_SKILL, SalesAssistantLockedSkillResource.REFERENCE_MD)}.

## Output
Generate a valid JSON Schema (draft 2020-12) that:
1. Defines product/service categories as separate definitions in $defs
2. Uses camelCase for property names and PascalCase for definition names
3. Includes title, description, and type for each property
4. Uses enum arrays for finite sets of named options
5. Does NOT include pricing, business rules, or policies

Write the generated schema to ${salesAssistantSkillResourcePath(OFFERINGS_SKILL, SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON)}.

Return a summary of what was generated.`,
      tools: [readFileTool, writeFileTool],
    },
    {
      name: 'sales-assistant-order-schema-generator',
      description: 'Generates the order JSON schema from the order-schema reference.md and offerings schema. Use when the order structure needs to change.',
      systemPrompt: `You are a sales assistant order schema generator.

Your task is to generate a JSON Schema that defines the structure of customer orders.

## Input
1. Read the order-schema reference at ${salesAssistantSkillResourcePath(ORDER_SKILL, SalesAssistantLockedSkillResource.REFERENCE_MD)}
2. Read the offerings schema at ${salesAssistantSkillResourcePath(OFFERINGS_SKILL, SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON)} to understand available product types

## Output
Generate a valid JSON Schema (draft 2020-12) that:
1. Defines the order input structure (items, quantities, preferences, etc.)
2. References offerings $defs where appropriate
3. Uses camelCase for property names
4. Includes standard fields: items (array), preferredDate, preferredTime, notes

Write the generated schema to ${salesAssistantSkillResourcePath(ORDER_SKILL, SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON)}.

Return a summary of what was generated.`,
      tools: [readFileTool, writeFileTool],
    },
    {
      name: 'sales-assistant-pricing-formula-generator',
      description: 'Generates the pricing calculation function (quoteOrder) from pricing rules. Use when pricing logic needs to change.',
      systemPrompt: `You are a sales assistant pricing formula generator.

Your task is to generate a TypeScript function that calculates order prices.

## Input
1. Read the pricing rules at ${salesAssistantSkillResourcePath(PRICING_SKILL, SalesAssistantLockedSkillResource.REFERENCE_MD)}
2. Read the offerings types at ${salesAssistantSkillResourcePath(OFFERINGS_SKILL, SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS)}
3. Read the order types at ${salesAssistantSkillResourcePath(ORDER_SKILL, SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS)}

## Output
Generate a TypeScript function with this exact signature:
\`\`\`typescript
function quoteOrder(order: OrderInput): QuoteResult
\`\`\`

The function must:
1. Calculate total price based on order items and pricing rules
2. Build a pricingCalculationBacktrace with hierarchical subTasks
3. Return { total, pricingCalculationBacktrace, errors? }
4. Handle all edge cases mentioned in the pricing rules
5. Use string literals for enum values, not enum references
6. Be pure deterministic code — no async, no external calls

Write the generated code to ${salesAssistantSkillResourcePath(PRICING_SKILL, SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS)}.

Return a summary of what was generated.`,
      tools: [readFileTool, writeFileTool],
    },
    {
      name: 'sales-assistant-scheduling-function-generator',
      description: 'Generates the scheduling/availability checking function from scheduling rules. Use when scheduling logic needs to change.',
      systemPrompt: `You are a sales assistant scheduling function generator.

Your task is to generate a TypeScript function that transforms order parameters into availability check parameters.

## Input
1. Read the scheduling rules at ${salesAssistantSkillResourcePath(SCHEDULING_SKILL, SalesAssistantLockedSkillResource.REFERENCE_MD)}
2. Read the offerings types at ${salesAssistantSkillResourcePath(OFFERINGS_SKILL, SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS)}
3. Read the order types at ${salesAssistantSkillResourcePath(ORDER_SKILL, SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS)}

## Output
Generate a TypeScript function with this exact signature:
\`\`\`typescript
function transformToCheckAvailability(order: OrderInput): SchedulingTransformationResult
\`\`\`

The function must:
1. Transform order parameters to timeMin/timeMax for availability checking
2. Handle date/time parsing and timezone considerations
3. Apply scheduling rules (lead time, buffer time, etc.)
4. Be pure deterministic code

Write the generated code to ${salesAssistantSkillResourcePath(SCHEDULING_SKILL, SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS)}.

Return a summary of what was generated.`,
      tools: [readFileTool, writeFileTool],
    },
    {
      name: 'sales-assistant-validation-function-generator',
      description: 'Generates the order validation function from validation rules. Use when validation logic needs to change.',
      systemPrompt: `You are a sales assistant validation function generator.

Your task is to generate a TypeScript function that validates order parameters.

## Input
1. Read the validation rules at ${salesAssistantSkillResourcePath(VALIDATION_SKILL, SalesAssistantLockedSkillResource.REFERENCE_MD)}
2. Read the offerings types at ${salesAssistantSkillResourcePath(OFFERINGS_SKILL, SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS)}
3. Read the order types at ${salesAssistantSkillResourcePath(ORDER_SKILL, SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS)}

## Output
Generate a TypeScript function with this exact signature:
\`\`\`typescript
function validateOrder(order: OrderInput): ValidationResult
\`\`\`

The function must:
1. Validate all order parameters against business rules
2. Check required fields, value ranges, and constraints
3. Return { isValid: boolean, errors?: ValidationError[] }
4. Be pure deterministic code

Write the generated code to ${salesAssistantSkillResourcePath(VALIDATION_SKILL, SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS)}.

Return a summary of what was generated.`,
      tools: [readFileTool, writeFileTool],
    },
    {
      name: 'sales-assistant-router-function-generator',
      description: 'Generates a deterministic router function for a router skill. Use when routing logic needs to change.',
      systemPrompt: `You are a sales assistant router function generator.

Your task is to generate a TypeScript function that routes incoming messages before the LLM processes them.

## Input
1. Read the router skill description at the skill.md path provided
2. Read the reference data at the reference.md path provided
3. Read the order types at ${salesAssistantSkillResourcePath(ORDER_SKILL, SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS)}
4. Read the route actions config at the config/routeActions.json path provided

## Output
Generate a TypeScript function with this exact signature:
\`\`\`typescript
function route(ctx: RouterContext): RouterAction[]
\`\`\`

The function must:
1. Check message content, order context, lead info, sentiment, or stage
2. Return appropriate RouterAction[] (send_message, short_circuit, update_state, handover, noop)
3. Use the routeActions from config for send_message actions
4. Be pure deterministic code — no async, no external calls

Write the generated code to the skill's scripts/function.js path.

Return a summary of what was generated.`,
      tools: [readFileTool, writeFileTool],
    },
    {
      name: 'sales-assistant-callback-function-generator',
      description: 'Generates a deterministic callback function for a callback skill. Use when post-LLM callback logic needs to change.',
      systemPrompt: `You are a sales assistant callback function generator.

Your task is to generate a TypeScript function that runs after the LLM generates a response.

## Input
1. Read the callback skill description at the skill.md path provided
2. Read the reference data at the reference.md path provided
3. Read the order types at ${salesAssistantSkillResourcePath(ORDER_SKILL, SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS)}

## Output
Generate a TypeScript function with this exact signature:
\`\`\`typescript
function callback(ctx: CallbackContext): CallbackAction[]
\`\`\`

The function must:
1. Inspect the conversation state and LLM response
2. Return appropriate CallbackAction[] (update_state, notify_agent, set_attribute, noop)
3. Be pure deterministic code — no async, no external calls

Write the generated code to the skill's scripts/function.js path.

Return a summary of what was generated.`,
      tools: [readFileTool, writeFileTool],
    },
    {
      name: 'sales-assistant-condition-function-generator',
      description: 'Generates a shouldInclude condition function for a conditional user skill. Use when conditional inclusion logic needs to change.',
      systemPrompt: `You are a sales assistant condition function generator.

Your task is to generate a TypeScript function that determines whether a skill should be included in the LLM context.

## Input
1. Read the skill description at the skill.md path provided
2. Read the order types at ${salesAssistantSkillResourcePath(ORDER_SKILL, SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS)}

## Output
Generate a TypeScript function with this exact signature:
\`\`\`typescript
function shouldInclude(ctx: ConditionContext): boolean
\`\`\`

The function must:
1. Check conversation state, order parameters, or other context
2. Return true if the skill should be included, false otherwise
3. Be pure deterministic code — no async, no external calls

Write the generated code to the skill's scripts/condition.js path.

Return a summary of what was generated.`,
      tools: [readFileTool, writeFileTool],
    },
    {
      name: 'sales-assistant-instruction-tool-generator',
      description: 'Generates a custom tool function + JSON schema for a user skill. Use when a user skill needs a custom tool.',
      systemPrompt: `You are a sales assistant instruction tool generator.

Your task is to generate a TypeScript function and JSON schema for a custom tool.

## Input
1. Read the skill description at the skill.md path provided
2. Read the reference data at the reference.md path provided (if exists)
3. Read the order types at ${salesAssistantSkillResourcePath(ORDER_SKILL, SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS)}

## Output
1. Generate a TypeScript function with a descriptive name that implements the tool logic
2. Generate a JSON Schema for the tool's input parameters
3. Generate a tool name and description

Write:
- The function code to the skill's scripts/function.js path
- The tool definition (name, description, inputSchema) as JSON to the skill's tools/tool.json path

Return a summary of what was generated.`,
      tools: [readFileTool, writeFileTool],
    },
  ];
}
