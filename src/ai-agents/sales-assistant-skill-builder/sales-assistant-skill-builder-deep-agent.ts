/**
 * Agent module — main agent with code interpreter, versioning tools, shared types.
 */
import { createDeepAgent } from 'deepagents';
import { initChatModel } from 'langchain/chat_models/universal';
import { createCodeInterpreterMiddleware } from '@langchain/quickjs';
import { getLogger } from '@logtape/logtape';
import { AllowedDecision, DeepAgentRunMode } from '../../schemas/enums.schema.js';
import { buildSkillFrontmatterMap, buildFileTreeString } from './utils.js';
import { buildSystemPrompt } from './system-prompt.js';
import { buildSkillFileReadTool, buildSkillFileWriteTool, buildSkillFileEditTool } from './tools/file-tools.js';
import { buildVersioningTools } from './tools/versioning-tools.js';
import { buildCodeGenerationTools } from './tools/code-gen-tools.js';

export type { SalesAssistantSkillBuilderBuildAgentParams, CodeGenerationServices } from './types.js';

const logger = getLogger(['skill-builder-deep-agent']);

const PTC_TOOL_NAMES = [
  'read_skill_file', 'write_skill_file', 'edit_skill_file',
  'generate_offerings_schema', 'generate_order_schema', 'generate_pricing_formula',
  'generate_scheduling_function', 'generate_validation_function',
  'generate_router_function', 'generate_callback_function',
  'generate_condition_function', 'generate_instruction_tool',
  'update_skill_version', 'detect_stale_skills', 'validate_commit',
  'get_skill_status', 'mark_skills_clean', 'commit_changes', 'grade_cascade', 'ask_user',
];

const CODE_INTERPRETER_SYSTEM_PROMPT = `You are a code interpreter for skill code generation.

GOAL: Keep regenerating code until grade_cascade returns { result: "satisfied" }.

When regenerating skills:
1. Always follow dependency order: offerings → order-schema → pricing/scheduling/validation
2. After regenerating each skill, mark it clean with mark_skills_clean
3. After regenerating all stale skills, call grade_cascade
4. If grade_cascade returns "needs_revision", check per-criterion gaps and continue regenerating
5. NEVER stop mid-cascade — keep going until grade_cascade returns "satisfied"

Use get_skill_status to check current state at any time.`;

export async function buildSalesAssistantSkillBuilderDeepAgent(p: import('./types.js').SalesAssistantSkillBuilderBuildAgentParams) {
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
      ptc: PTC_TOOL_NAMES,
      systemPrompt: CODE_INTERPRETER_SYSTEM_PROMPT,
    }),
  ];

  const interruptOn = p.mode === DeepAgentRunMode.APPROVAL_REQUIRED
    ? {
        eval: { allowedDecisions: [AllowedDecision.APPROVE, AllowedDecision.REJECT] },
        write_skill_file: { allowedDecisions: [AllowedDecision.APPROVE, AllowedDecision.EDIT, AllowedDecision.REJECT] },
        edit_skill_file: { allowedDecisions: [AllowedDecision.APPROVE, AllowedDecision.EDIT, AllowedDecision.REJECT] },
        commit_changes: { allowedDecisions: [AllowedDecision.APPROVE, AllowedDecision.REJECT] },
      }
    : undefined;

  const agent = createDeepAgent({
    model: model,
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
