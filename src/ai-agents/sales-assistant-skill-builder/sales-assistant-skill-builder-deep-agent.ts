/**
 * Agent module — main agent with code interpreter, versioning tools, shared types.
 */
import { tool } from 'langchain';
import { z } from 'zod';
import { createDeepAgent } from 'deepagents';
import { initChatModel } from 'langchain/chat_models/universal';
import { createCodeInterpreterMiddleware } from '@langchain/quickjs';
import { getLogger } from '@logtape/logtape';
import type { BaseStore } from '@langchain/langgraph';
import { interrupt } from '@langchain/langgraph';
import type { ObjectId } from 'mongodb';
import type { LangchainInitModelConfigDoc } from '../../collections/byok.collections.js';
import type { BusinessEntityDoc } from '../../collections/businesses.collections.js';
import { AllowedDecision, DeepAgentRunMode, SkillNodeLoader, LOCKED_SKILL_NAMES, SalesAssistantLockedSkillResource } from '../../schemas/enums.schema.js';
import type { SalesAssistantSkillBuilderSkillFileBackend } from './sales-assistant-skill-builder-skill-file-backend.js';
import type { MongoDBSaver } from '@langchain/langgraph-checkpoint-mongodb';
import type { SkillMetadataService } from '../../storage/codebase/skill-metadata.service.js';
import type { AiOfferingsJsonSchemaGenerationAgentService } from './subagent-tools/offerings/ai-offerings-json-schema-generation.agent.js';
import type { AiOrderJsonSchemaGenerationAgentService } from './subagent-tools/orders/ai-order-json-schema-generation.agent.js';
import type { AiOrderParameterValidationGenerationAgentService } from './subagent-tools/orders/ai-order-validation-function-generation.agent.js';
import type { AiPricingFormulaGenerationAgentService } from './subagent-tools/functions/ai-pricing-formula-generation.agent.js';
import type { AiSchedulingTransformationFunctionGenerationAgentService } from './subagent-tools/functions/ai-scheduling-transformation-function-generation.agent.js';
import type { AiConditionalPromptGenerationAgentService } from './subagent-tools/instructions/ai-conditional-prompt-generation.agent.js';
import type { AiDeterministicCallbackGenerationAgentService } from './subagent-tools/instructions/ai-deterministic-callback-generation.agent.js';
import type { AiDeterministicRouterGenerationAgentService } from './subagent-tools/instructions/ai-deterministic-router-generation.agent.js';
import type { AiInstructionToolFunctionGenerationAgentService } from './subagent-tools/instructions/ai-instruction-tool-function-generation.agent.js';

const logger = getLogger(['skill-builder-deep-agent']);

// ─── Shared Helpers ───────────────────────────────────────────────────────────

export function salesAssistantSkillResourcePath(skillName: string, resource: SalesAssistantLockedSkillResource): string {
  return `/${skillName}${resource}`;
}

function buildFileTreeString(files: Array<{ path: string }>, frontmatterMap?: Map<string, { name?: string; description?: string; locked_by?: string }>): string {
  if (files.length === 0) return '(no files yet)';
  const paths = files.map((f) => f.path).sort();
  const lines: string[] = [];
  const dirs = new Set<string>();
  for (const p of paths) {
    const parts = p.split('/').filter(Boolean);
    for (let i = 1; i < parts.length; i++) {
      dirs.add('/' + parts.slice(0, i).join('/'));
    }
  }
  const sortedDirs = [...dirs].sort();
  const allEntries = [...sortedDirs.map((d) => ({ path: d, isDir: true })), ...paths.map((p) => ({ path: p, isDir: false }))];
  allEntries.sort((a, b) => a.path.localeCompare(b.path));
  const depthMap = new Map<string, number>();
  for (const e of allEntries) {
    const depth = e.path.split('/').filter(Boolean).length - 1;
    depthMap.set(e.path, depth);
  }
  for (const e of allEntries) {
    const depth = depthMap.get(e.path) ?? 0;
    const indent = '  '.repeat(depth);
    const name = e.path.split('/').pop() ?? '';
    if (e.isDir) {
      let suffix = '';
      if (frontmatterMap) {
        const meta = frontmatterMap.get(e.path);
        if (meta) {
          if (meta.locked_by) {
            suffix = `  [locked: ${meta.locked_by}] ${meta.description ?? ''}`;
          } else {
            suffix = `  [user skill] ${meta.description ?? ''}`;
          }
        }
      }
      lines.push(`${indent}${name}/${suffix}`);
    } else {
      lines.push(`${indent}${name}`);
    }
  }
  return lines.join('\n');
}

function extractFrontmatter(content: string): { name?: string; description?: string; locked_by?: string } | undefined {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return undefined;
  const yaml = match[1];
  const result: Record<string, string> = {};
  for (const line of yaml.split('\n')) {
    const m = line.match(/^(\w+):\s*(.+)$/);
    if (m) result[m[1]] = m[2].trim();
  }
  return result as { name?: string; description?: string; locked_by?: string };
}

async function buildSkillFrontmatterMap(
  backend: { read: (path: string) => Promise<{ content?: string | Uint8Array; error?: string }> },
  files: Array<{ path: string }>,
): Promise<Map<string, { name?: string; description?: string; locked_by?: string }>> {
  const map = new Map<string, { name?: string; description?: string; locked_by?: string }>();
  const skillMdFiles = files.filter((f) => f.path.endsWith('/skill.md'));
  await Promise.all(skillMdFiles.map(async (f) => {
    const dir = f.path.replace(/\/skill\.md$/, '');
    const result = await backend.read(f.path);
    if (!result.error && typeof result.content === 'string') {
      const meta = extractFrontmatter(result.content);
      if (meta) map.set(dir, meta);
    }
  }));
  return map;
}

// ─── File Tools ───────────────────────────────────────────────────────────────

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

function buildSkillFileEditTool(backend: { edit: (filePath: string, oldString: string, newString: string, replaceAll?: boolean) => Promise<{ error?: string } | any> }) {
  return tool(
    async ({ filePath, oldString, newString, replaceAll }: { filePath: string; oldString: string; newString: string; replaceAll?: boolean }) => {
      logger.info('edit_skill_file "{filePath}"', { filePath });
      const result = await backend.edit(filePath, oldString, newString, replaceAll);
      if (result.error) {
        logger.warn('edit_skill_file failed for "{filePath}": {error}', { filePath, error: result.error });
        return `Error: ${result.error}`;
      }
      return `Updated ${filePath}`;
    },
    {
      name: 'edit_skill_file',
      description: 'Replace an existing substring (oldString) with a new substring (newString) in a file.',
      schema: z.object({
        filePath: z.string().describe('Absolute path to the skill file'),
        oldString: z.string().describe('The exact string content to be replaced'),
        newString: z.string().describe('The new string content to replace it with'),
        replaceAll: z.boolean().optional().describe('If true, replaces all occurrences.'),
      }),
    },
  );
}

// ─── System Prompt ────────────────────────────────────────────────────────────

function buildSystemPrompt(params: { supportedLanguageCodes: string[]; primaryLanguageCode: string; fileTree: string }): string {
  const { supportedLanguageCodes, primaryLanguageCode, fileTree } = params;

  return `You are a professional Sales Assistant Skill Builder.
Your workspace is a virtual filesystem of skill files. Each skill is a folder containing files that define how the chatbot behaves.

## YOUR ROLE

You READ files, PLAN changes, and EDIT files directly. After editing reference files, you write JavaScript code for the eval tool to orchestrate code generation deterministically via the code interpreter.

## CURRENT SKILL FILES

The following skill files currently exist in the skill filesystem:

\`\`\`
${fileTree}
\`\`\`

## SKILL STRUCTURE

A skill is a directory at an absolute path (e.g. /pricing-rules/, /faq/, /offerings/).
Each skill folder contains some combination of these files:

| File | Purpose | When to use |
|---|---|---|
| /skill.md | Instructions + YAML frontmatter (name, description, locked_by?) | Always required |
| /reference.md | Fact data in markdown (pricing rules, menu, hours, policies) | Most skills |
| /scripts/function.js | Generated executable code (pricing, router, callback, etc.) | Locked skills with code |
| /scripts/condition.js | shouldInclude function for conditional skills | Conditional user skills |
| /schema/schema.json | JSON Schema (source of truth, user-editable) | Schema skills |
| /schema/schema.ts | TypeScript type (derived, readonly, auto-generated) | Never write directly |
| /schema/dereferenced.json | Dereferenced schema (derived, readonly) | Never write directly |
| /config/routeActions.json | Router action configuration | Router skills |
| /tools/tool.json | Tool definition (name, description, input schema) | Tool skills |

## LOCKED vs USER SKILLS

**Locked skills** have a \`locked_by\` in skill.md. The platform owns skill.md. You can modify reference.md, scripts/, schema/, tools/.

**User skills** have no \`locked_by\`. You own everything.

### Available locked_by values:

| locked_by | Skill Name | Controls |
|---|---|---|
| ${SkillNodeLoader.OFFERINGS_SCHEMA} | ${LOCKED_SKILL_NAMES[SkillNodeLoader.OFFERINGS_SCHEMA]} | Products/services catalog |
| ${SkillNodeLoader.ORDER_SCHEMA} | ${LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA]} | Order input structure |
| ${SkillNodeLoader.PRICING_FORMULA} | ${LOCKED_SKILL_NAMES[SkillNodeLoader.PRICING_FORMULA]} | Price calculation |
| ${SkillNodeLoader.SCHEDULING_FUNCTION} | ${LOCKED_SKILL_NAMES[SkillNodeLoader.SCHEDULING_FUNCTION]} | Availability checking |
| ${SkillNodeLoader.ORDER_VALIDATION_FUNCTION} | ${LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_VALIDATION_FUNCTION]} | Order validation |
| ${SkillNodeLoader.ROUTER} | ${LOCKED_SKILL_NAMES[SkillNodeLoader.ROUTER]} | Pre-LLM routing |
| ${SkillNodeLoader.CALLBACK} | ${LOCKED_SKILL_NAMES[SkillNodeLoader.CALLBACK]} | Post-LLM callbacks |
| ${SkillNodeLoader.SYSTEM_PROMPT} | ${LOCKED_SKILL_NAMES[SkillNodeLoader.SYSTEM_PROMPT]} | System prompt + persona |

## DEPENDENCY GRAPH

When locked skills change, downstream skills MUST update:

\`\`\`
offerings_schema → order_schema → pricing_formula
                                 → scheduling_function
                                 → validation_function
\`\`\`

- offerings_schema must update FIRST
- order_schema depends on offerings
- pricing, scheduling, validation depend on order schema
- router, callback, system_prompt are independent

## VERSIONING

Each skill uses semantic versioning (semver):
- **MAJOR**: Breaking changes (removed offering, renamed field) → downstream MUST regen
- **MINOR**: New additions (new offering, new field) → downstream MAY need regen
- **PATCH**: Fixes (typo, formatting) → no downstream impact

After editing a reference file:
1. Determine the semver bump type based on what changed
2. Call \`update_skill_version\` to set the new version and dependencies
3. Check the returned stale skills list
4. Use the code interpreter to regenerate stale skills

## CODE INTERPRETER

After editing reference files, write JavaScript code for the eval tool to orchestrate code generation. The code interpreter can call tools via PTC (Programmatic Tool Calling).

Available PTC tools:
- \`tools.readSkillFile({ filePath })\` — read a skill file
- \`tools.writeSkillFile({ filePath, content })\` — write a skill file
- \`tools.editSkillFile({ filePath, oldString, newString, replaceAll })\` — partial edit a skill file
- \`tools.generateOfferingsSchema({ factsAboutBusiness })\` — generate offerings JSON schema
- \`tools.generateOrderSchema({ factsAboutBusiness, offeringsJsonSchema })\` — generate order schema
- \`tools.generatePricingFormula({ factsAboutBusiness, offeringsTsSchema, orderTsSchema })\` — generate pricing function
- \`tools.generateSchedulingFunction({ factsAboutBusiness, offeringsTsSchema, orderTsSchema })\` — generate scheduling function
- \`tools.generateValidationFunction({ factsAboutBusiness, offeringsTsSchema, orderTsSchema })\` — generate validation function
- \`tools.generateRouterFunction({ content, instructionId, routeActions, factsAboutBusiness, orderTsSchema })\` — generate router
- \`tools.generateCallbackFunction({ instructionContent, factsAboutBusiness, orderTsSchema })\` — generate callback
- \`tools.generateConditionFunction({ instructionContent, orderTsSchema })\` — generate condition
- \`tools.generateInstructionTool({ instructionContent, factsAboutBusiness, orderTsSchema })\` — generate tool
- \`tools.updateSkillVersion({ skillName, version, dependencies })\` — update version
- \`tools.detectStaleSkills({ changedSkill, newVersion })\` — detect stale downstream
- \`tools.validateCommit()\` — check if ready to commit
- \`tools.getSkillStatus()\` — get current versions/dirty status
- \`tools.markSkillsClean({ skillNames })\` — mark skills as regenerated
- \`tools.commitChanges({ message })\` — commit all changes (seal staging area)
- \`tools.gradeCascade()\` — grade cascade against rubric, returns per-criterion verdicts
- \`tools.askUser({ question })\` — ask the user a question and wait for response

## CASCADE ORDER

When regenerating multiple skills, follow dependency order:
1. offerings_schema (first)
2. order_schema (needs offerings schema)
3. pricing_formula, scheduling_function, validation_function (can run in parallel, need order schema)
4. router, callback, condition, instruction_tool (independent)

Example code interpreter pattern:
\`\`\`javascript
// Read reference file
const ref = await tools.readSkillFile({ filePath: "/offerings/reference.md" });

// Generate code
const schema = await tools.generateOfferingsSchema({ factsAboutBusiness: ref });

// Write output
await tools.writeSkillFile({ filePath: "/offerings/schema/schema.json", content: schema });

// Check cascade
const stale = await tools.detectStaleSkills({ changedSkill: "offerings", newVersion: "2.2.0" });

// Regenerate stale skills
for (const skill of stale) {
  // ... regenerate each skill
}

// Mark clean and validate
await tools.markSkillsClean({ skillNames: ["offerings"] });
const status = await tools.validateCommit();
status;
\`\`\`

## QUERY MODE

Read skill files and answer questions. No modifications.

## EDIT MODE

1. Read current state from skill files
2. Ask clarifying questions if needed
3. Present planned changes for approval
4. Edit reference files directly using edit_skill_file or write_skill_file
5. Determine semver bump and call update_skill_version
6. Write code interpreter code to regenerate stale skills
7. Call validate_commit — if not ready, continue regenerating
8. Repeat until validate_commit returns { ready: true }
9. Present final diff to user

## GOAL

Your objective is to apply ALL required changes and keep iterating until versions are consistent.

Rubric criteria (grade_cascade checks these):
- no_dirty_skills: All dirty skills have been regenerated
- All dependency version ranges are satisfied
- All skill versions are valid semver

You MUST NOT stop or ask the user to confirm until ALL criteria pass. After each cascade, call grade_cascade to check the rubric. If result is "needs_revision", continue regenerating. Only stop when result is "satisfied".

## RULES

1. Always read_skill_file before planning changes.
2. Never guess when you can ask.
3. Declarative language code: ${primaryLanguageCode}. Supported: ${supportedLanguageCodes.join(', ')}.
4. After editing reference files, use the code interpreter for deterministic code generation.
5. Always validate commit before asking user to confirm.
6. NEVER stop mid-cascade. Keep going until validate_commit returns { ready: true }.`;
}

// ─── Versioning Tools ─────────────────────────────────────────────────────────

function buildVersioningTools(skillMetadata: SkillMetadataService, stagingAreaId: ObjectId, commitFn?: (message: string) => Promise<void>) {
  const askUser = tool(
    async ({ question }: { question: string }) => {
      logger.info('ask_user: {question}', { question });
      const response = interrupt({
        type: 'question',
        question,
        message: question,
      }) as { answer?: string };
      return response.answer || 'No response provided';
    },
    {
      name: 'ask_user',
      description: 'Ask the user a question and wait for their response. Use for clarifying questions or suggestions.',
      schema: z.object({
        question: z.string().describe('The question to ask the user'),
      }),
    },
  );

  const updateSkillVersion = tool(
    async ({ skillName, version, dependencies }: { skillName: string; version: string; dependencies: Record<string, string> }) => {
      logger.info('update_skill_version {skill} → {version}', { skill: skillName, version });
      const staleSkills = await skillMetadata.updateSkillVersion(stagingAreaId, skillName, version, dependencies);
      return JSON.stringify({ version, staleSkills });
    },
    {
      name: 'update_skill_version',
      description: 'Update a skill version after editing. Returns list of stale downstream skills.',
      schema: z.object({
        skillName: z.string().describe('Skill name (e.g. "offerings", "order-schema")'),
        version: z.string().describe('New semver version (e.g. "2.1.0")'),
        dependencies: z.record(z.string(), z.string()).describe('Dependency ranges (e.g. { "offerings": ">=2.0.0 <3.0.0" })'),
      }),
    },
  );

  const detectStaleSkills = tool(
    async ({ changedSkill, newVersion }: { changedSkill: string; newVersion: string }) => {
      logger.info('detect_stale_skills {skill} → {version}', { skill: changedSkill, version: newVersion });
      const stale = await skillMetadata.detectStaleSkills(stagingAreaId, changedSkill, newVersion);
      return JSON.stringify({ staleSkills: stale });
    },
    {
      name: 'detect_stale_skills',
      description: 'Detect which downstream skills are stale after a skill version change.',
      schema: z.object({
        changedSkill: z.string().describe('The skill that changed'),
        newVersion: z.string().describe('The new version of the changed skill'),
      }),
    },
  );

  const validateCommit = tool(
    async () => {
      logger.info('validate_commit');
      const result = await skillMetadata.validateCommit(stagingAreaId);
      return JSON.stringify(result);
    },
    {
      name: 'validate_commit',
      description: 'Validate if all dirty skills have been regenerated and dependency ranges are satisfied.',
      schema: z.object({}),
    },
  );

  const getSkillStatus = tool(
    async () => {
      logger.info('get_skill_status');
      const status = await skillMetadata.getSkillStatus(stagingAreaId);
      return JSON.stringify(status);
    },
    {
      name: 'get_skill_status',
      description: 'Get current skill versions, dependencies, and dirty skills.',
      schema: z.object({}),
    },
  );

  const markSkillsClean = tool(
    async ({ skillNames }: { skillNames: string[] }) => {
      logger.info('mark_skills_clean {skills}', { skills: skillNames });
      await skillMetadata.markClean(stagingAreaId, skillNames);
      return `Marked ${skillNames.join(', ')} as clean`;
    },
    {
      name: 'mark_skills_clean',
      description: 'Mark skills as clean after successful regeneration.',
      schema: z.object({
        skillNames: z.array(z.string()).describe('List of skill names to mark as clean'),
      }),
    },
  );

  const commitChanges = tool(
    async ({ message }: { message: string }) => {
      logger.info('commit_changes: {message}', { message });
      if (!commitFn) return 'Error: Commit not available in this context';
      try {
        await commitFn(message);
        return `Committed: ${message}`;
      } catch (err) {
        return `Error: ${err instanceof Error ? err.message : String(err)}`;
      }
    },
    {
      name: 'commit_changes',
      description: 'Commit all changes by sealing the staging area into a new generation. Call after user confirms.',
      schema: z.object({
        message: z.string().describe('Commit message describing what changed'),
      }),
    },
  );

  const gradeCascade = tool(
    async () => {
      logger.info('grade_cascade');
      const status = await skillMetadata.getSkillStatus(stagingAreaId);
      const validation = await skillMetadata.validateCommit(stagingAreaId);

      const criteria = [];

      // Criterion 1: No dirty skills remaining
      criteria.push({
        name: 'no_dirty_skills',
        passed: status.dirtySkills.length === 0,
        gap: status.dirtySkills.length > 0
          ? `Dirty skills remaining: ${status.dirtySkills.join(', ')}`
          : undefined,
      });

      // Criterion 2: All dependency ranges satisfied
      for (const [skill, deps] of Object.entries(status.dependencies)) {
        for (const [dep, range] of Object.entries(deps)) {
          const depVersion = status.versions[dep];
          if (depVersion) {
            // Use semver check
            const satisfies = require('semver').satisfies(depVersion, range);
            criteria.push({
              name: `${skill}_dep_${dep}`,
              passed: satisfies,
              gap: !satisfies ? `${skill} needs ${dep} ${range}, has ${depVersion}` : undefined,
            });
          }
        }
      }

      // Criterion 3: All versions are valid semver
      for (const [skill, version] of Object.entries(status.versions)) {
        const valid = require('semver').valid(version) !== null;
        criteria.push({
          name: `${skill}_valid_version`,
          passed: valid,
          gap: !valid ? `${skill} has invalid version: ${version}` : undefined,
        });
      }

      const allPassed = criteria.every(c => c.passed);
      const result = allPassed ? 'satisfied' : 'needs_revision';

      return JSON.stringify({
        result,
        criteria,
        explanation: allPassed
          ? 'All criteria satisfied. Ready to commit.'
          : `${criteria.filter(c => !c.passed).length} criteria failed. Continue regenerating.`,
      });
    },
    {
      name: 'grade_cascade',
      description: 'Grade the cascade against rubric criteria. Returns per-criterion verdicts. Use after regenerating to check if more work is needed.',
      schema: z.object({}),
    },
  );

  return [askUser, updateSkillVersion, detectStaleSkills, validateCommit, getSkillStatus, markSkillsClean, commitChanges, gradeCascade];
}

// ─── Code Generation Tools (for PTC) ──────────────────────────────────────────

function buildCodeGenerationTools(
  services: CodeGenerationServices,
  llmConfig: LangchainInitModelConfigDoc,
  businessEntityId: ObjectId,
  tenantId: ObjectId,
  businessEntity: BusinessEntityDoc,
) {
  const generateOfferingsSchema = tool(
    async ({ factsAboutBusiness }: { factsAboutBusiness: string }) => {
      logger.info('generate_offerings_schema');
      const result = await services.offeringsSchema.generateJsonSchema({ factsAboutBusiness, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_offerings_schema',
      description: 'Generate offerings JSON schema from business facts.',
      schema: z.object({ factsAboutBusiness: z.string() }),
    },
  );

  const generateOrderSchema = tool(
    async ({ factsAboutBusiness, offeringsJsonSchema }: { factsAboutBusiness: string; offeringsJsonSchema?: string }) => {
      logger.info('generate_order_schema');
      const result = await services.orderSchema.generateJsonSchema({ factsAboutBusiness, offeringsJsonSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_order_schema',
      description: 'Generate order JSON schema from business facts and offerings schema.',
      schema: z.object({ factsAboutBusiness: z.string(), offeringsJsonSchema: z.string().optional() }),
    },
  );

  const generatePricingFormula = tool(
    async ({ factsAboutBusiness, offeringsTsSchema, orderTsSchema }: { factsAboutBusiness: string; offeringsTsSchema: string; orderTsSchema: string }) => {
      logger.info('generate_pricing_formula');
      const result = await services.pricingFormula.generatePricingFormula({ factsAboutBusiness, offeringsTsSchema, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_pricing_formula',
      description: 'Generate pricing calculation function (quoteOrder) from pricing rules.',
      schema: z.object({ factsAboutBusiness: z.string(), offeringsTsSchema: z.string(), orderTsSchema: z.string() }),
    },
  );

  const generateSchedulingFunction = tool(
    async ({ factsAboutBusiness, offeringsTsSchema, orderTsSchema }: { factsAboutBusiness: string; offeringsTsSchema: string; orderTsSchema: string }) => {
      logger.info('generate_scheduling_function');
      const result = await services.schedulingFunction.generateTransformationFunction({ factsAboutBusiness, offeringsTsSchema, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_scheduling_function',
      description: 'Generate scheduling/availability checking function.',
      schema: z.object({ factsAboutBusiness: z.string(), offeringsTsSchema: z.string(), orderTsSchema: z.string() }),
    },
  );

  const generateValidationFunction = tool(
    async ({ factsAboutBusiness, offeringsTsSchema, orderTsSchema }: { factsAboutBusiness: string; offeringsTsSchema: string; orderTsSchema: string }) => {
      logger.info('generate_validation_function');
      const result = await services.validationFunction.generateValidationFunction({ factsAboutBusiness, offeringsTsSchema, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_validation_function',
      description: 'Generate order validation function.',
      schema: z.object({ factsAboutBusiness: z.string(), offeringsTsSchema: z.string(), orderTsSchema: z.string() }),
    },
  );

  const generateRouterFunction = tool(
    async ({ content, instructionId, routeActions, factsAboutBusiness, orderTsSchema }: { content: string; instructionId: string; routeActions: any[]; factsAboutBusiness: string; orderTsSchema: string }) => {
      logger.info('generate_router_function');
      const result = await services.routerFunction.generateRouterFunction({ content, instructionId, routeActions, factsAboutBusiness, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_router_function',
      description: 'Generate deterministic router function.',
      schema: z.object({ content: z.string(), instructionId: z.string(), routeActions: z.array(z.any()), factsAboutBusiness: z.string(), orderTsSchema: z.string() }),
    },
  );

  const generateCallbackFunction = tool(
    async ({ instructionContent, factsAboutBusiness, orderTsSchema }: { instructionContent: string; factsAboutBusiness: string; orderTsSchema: string }) => {
      logger.info('generate_callback_function');
      const result = await services.callbackFunction.generateCallback({ instructionContent, factsAboutBusiness, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_callback_function',
      description: 'Generate deterministic callback function.',
      schema: z.object({ instructionContent: z.string(), factsAboutBusiness: z.string(), orderTsSchema: z.string() }),
    },
  );

  const generateConditionFunction = tool(
    async ({ instructionContent, orderTsSchema }: { instructionContent: string; orderTsSchema: string }) => {
      logger.info('generate_condition_function');
      const result = await services.conditionFunction.generateCondition({ instructionContent, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_condition_function',
      description: 'Generate shouldInclude condition function.',
      schema: z.object({ instructionContent: z.string(), orderTsSchema: z.string() }),
    },
  );

  const generateInstructionTool = tool(
    async ({ instructionContent, factsAboutBusiness, orderTsSchema }: { instructionContent: string; factsAboutBusiness: string; orderTsSchema: string }) => {
      logger.info('generate_instruction_tool');
      const result = await services.instructionTool.generateTool({ instructionContent, factsAboutBusiness, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return JSON.stringify({ code: result.code, jsonSchema: result.jsonSchema, name: result.name, description: result.description });
    },
    {
      name: 'generate_instruction_tool',
      description: 'Generate custom tool function + JSON schema.',
      schema: z.object({ instructionContent: z.string(), factsAboutBusiness: z.string(), orderTsSchema: z.string() }),
    },
  );

  return [
    generateOfferingsSchema, generateOrderSchema, generatePricingFormula,
    generateSchedulingFunction, generateValidationFunction, generateRouterFunction,
    generateCallbackFunction, generateConditionFunction, generateInstructionTool,
  ];
}

// ─── Factory ──────────────────────────────────────────────────────────────────

export interface CodeGenerationServices {
  offeringsSchema: AiOfferingsJsonSchemaGenerationAgentService;
  orderSchema: AiOrderJsonSchemaGenerationAgentService;
  pricingFormula: AiPricingFormulaGenerationAgentService;
  schedulingFunction: AiSchedulingTransformationFunctionGenerationAgentService;
  validationFunction: AiOrderParameterValidationGenerationAgentService;
  routerFunction: AiDeterministicRouterGenerationAgentService;
  callbackFunction: AiDeterministicCallbackGenerationAgentService;
  conditionFunction: AiConditionalPromptGenerationAgentService;
  instructionTool: AiInstructionToolFunctionGenerationAgentService;
}

export interface SalesAssistantSkillBuilderBuildAgentParams {
  llmConfig: LangchainInitModelConfigDoc;
  backend: SalesAssistantSkillBuilderSkillFileBackend;
  checkpointer: MongoDBSaver;
  store?: BaseStore;
  mode: DeepAgentRunMode;
  supportedLanguageCodes: string[];
  defaultTargetLanguage: string;
  businessEntityId: ObjectId;
  tenantId: ObjectId;
  businessEntity: BusinessEntityDoc;
  codeGenServices: CodeGenerationServices;
  skillMetadata: SkillMetadataService;
  stagingAreaId: ObjectId;
  commitChanges?: (message: string) => Promise<void>;
}

export async function buildSalesAssistantSkillBuilderDeepAgent(p: SalesAssistantSkillBuilderBuildAgentParams) {
  logger.info('Building skill builder agent', { mode: p.mode, model: p.llmConfig.model });

  const model = await initChatModel(p.llmConfig.model, {
    ...p.llmConfig.additionalConfig,
    modelProvider: p.llmConfig.provider,
    temperature: 0.1,
  });

  const { files } = await p.backend.glob('**');
  const frontmatterMap = await buildSkillFrontmatterMap(p.backend, files ?? []);
  const fileTree = buildFileTreeString(files ?? [], frontmatterMap);

  const systemPrompt = buildSystemPrompt({
    supportedLanguageCodes: p.supportedLanguageCodes,
    primaryLanguageCode: p.defaultTargetLanguage,
    fileTree,
  });

  const readFileTool = buildSkillFileReadTool(p.backend);
  const writeFileTool = buildSkillFileWriteTool(p.backend);
  const editFileTool = buildSkillFileEditTool(p.backend);
  const versioningTools = buildVersioningTools(p.skillMetadata, p.stagingAreaId, p.commitChanges);
  const codeGenTools = buildCodeGenerationTools(
    p.codeGenServices, p.llmConfig, p.businessEntityId, p.tenantId, p.businessEntity,
  );

  const middleware = [
    createCodeInterpreterMiddleware({
      ptc: [
        'read_skill_file', 'write_skill_file', 'edit_skill_file',
        'generate_offerings_schema', 'generate_order_schema', 'generate_pricing_formula',
        'generate_scheduling_function', 'generate_validation_function',
        'generate_router_function', 'generate_callback_function',
        'generate_condition_function', 'generate_instruction_tool',
        'update_skill_version', 'detect_stale_skills', 'validate_commit',
        'get_skill_status', 'mark_skills_clean', 'commit_changes', 'grade_cascade', 'ask_user',
      ],
      systemPrompt: `You are a code interpreter for skill code generation.

GOAL: Keep regenerating code until grade_cascade returns { result: "satisfied" }.

When regenerating skills:
1. Always follow dependency order: offerings → order-schema → pricing/scheduling/validation
2. After regenerating each skill, mark it clean with mark_skills_clean
3. After regenerating all stale skills, call grade_cascade
4. If grade_cascade returns "needs_revision", check per-criterion gaps and continue regenerating
5. NEVER stop mid-cascade — keep going until grade_cascade returns "satisfied"

Use get_skill_status to check current state at any time.`,
    }),
  ] as any;

  const interruptOn = p.mode === DeepAgentRunMode.APPROVAL_REQUIRED
    ? {
        eval: { allowedDecisions: [AllowedDecision.APPROVE, AllowedDecision.REJECT] },
        write_skill_file: { allowedDecisions: [AllowedDecision.APPROVE, AllowedDecision.EDIT, AllowedDecision.REJECT] },
        edit_skill_file: { allowedDecisions: [AllowedDecision.APPROVE, AllowedDecision.EDIT, AllowedDecision.REJECT] },
        commit_changes: { allowedDecisions: [AllowedDecision.APPROVE, AllowedDecision.REJECT] },
      }
    : undefined;

  const agent = createDeepAgent({
    model: model as any,
    backend: p.backend,
    checkpointer: p.checkpointer,
    store: p.store,
    systemPrompt,
    interruptOn,
    middleware,
    tools: [readFileTool, writeFileTool, editFileTool, ...versioningTools, ...codeGenTools],
  });

  logger.info('Skill builder agent created');
  return agent;
}
