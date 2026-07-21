/**
 * Skill builder deep agent — main KB editor + skill-code-generator subagent.
 */
import { createDeepAgent, registerHarnessProfile } from 'deepagents';
import { initChatModel } from 'langchain/chat_models/universal';
import { getLogger } from '@logtape/logtape';
import { AllowedDecision, DeepAgentRunMode } from '../../schemas/enums.schema.js';
import { buildSkillFrontmatterMap, buildFileTreeString } from './utils.js';
import { buildMainSystemPrompt } from './prompts/main-system-prompt.js';
import { buildSkillFileReadTool, buildUpdateKbTool } from './tools/kb-tools.js';
import { buildMainVersioningTools } from './tools/versioning-tools.js';
import { buildSkillCodeGeneratorSubAgent } from './subagents/skill-code-generator.js';

import type {
  SalesAssistantSkillBuilderBuildAgentParams,
  CodeGenerationServices,
} from './types.js';
export type { SalesAssistantSkillBuilderBuildAgentParams, CodeGenerationServices };

const logger = getLogger(['skill-builder-deep-agent']);

/**
 * Disable Deep Agents' auto general-purpose subagent for this model/provider.
 * createDeepAgent is only used by the skill builder in this monorepo; GP would
 * share main tools and compete with skill-code-generator for task routing.
 */
function disableGeneralPurposeSubagent(provider: string, model: string): void {
  const profile = { generalPurposeSubagent: { enabled: false as const } };
  const providerKey = String(provider || '').trim();
  const modelKey = String(model || '').trim();
  if (providerKey) {
    registerHarnessProfile(providerKey, profile);
  }
  if (modelKey.includes(':')) {
    registerHarnessProfile(modelKey, profile);
  } else if (providerKey && modelKey) {
    registerHarnessProfile(`${providerKey}:${modelKey}`, profile);
  }
}

export async function buildSalesAssistantSkillBuilderDeepAgent(
  p: SalesAssistantSkillBuilderBuildAgentParams,
) {
  logger.info('Building skill builder agent', { mode: p.mode, model: p.llmConfig.model });

  disableGeneralPurposeSubagent(String(p.llmConfig.provider), p.llmConfig.model);

  const model = await initChatModel(p.llmConfig.model, {
    ...p.llmConfig.additionalConfig,
    modelProvider: p.llmConfig.provider,
    temperature: 0.1,
  });

  const { files } = await p.backend.glob('**');
  const frontmatterMap = await buildSkillFrontmatterMap(p.backend, files ?? []);
  const fileTree = buildFileTreeString(files ?? [], frontmatterMap);

  const systemPrompt = buildMainSystemPrompt({
    supportedLanguageCodes: p.supportedLanguageCodes,
    primaryLanguageCode: p.defaultTargetLanguage,
    fileTree,
  });

  // Main agent: knowledge docs only + status/commit/ask. No codegen tools, no CI.
  const readFileTool = buildSkillFileReadTool(p.backend);
  const updateKbTool = buildUpdateKbTool(p.backend, p.skillMetadata, p.stagingAreaId);
  const mainVersioningTools = buildMainVersioningTools(
    p.skillMetadata,
    p.stagingAreaId,
    p.commitChanges,
  );

  const skillCodeGenerator = buildSkillCodeGeneratorSubAgent({
    backend: p.backend,
    skillMetadata: p.skillMetadata,
    stagingAreaId: p.stagingAreaId,
    codeGenServices: p.codeGenServices,
    llmConfig: p.llmConfig,
    businessEntityId: p.businessEntityId,
    tenantId: p.tenantId,
    businessEntity: p.businessEntity,
  });

  // commit_changes ALWAYS requires human approval.
  // update_kb requires approval only in APPROVAL_REQUIRED mode.
  const baseInterruptOn =
    p.mode === DeepAgentRunMode.APPROVAL_REQUIRED
      ? {
          update_kb: {
            allowedDecisions: [
              AllowedDecision.APPROVE,
              AllowedDecision.EDIT,
              AllowedDecision.REJECT,
            ],
          },
        }
      : undefined;

  const interruptOn = {
    ...baseInterruptOn,
    commit_changes: {
      allowedDecisions: [AllowedDecision.APPROVE, AllowedDecision.REJECT],
    },
  };

  const agent = createDeepAgent({
    model,
    backend: p.backend,
    checkpointer: p.checkpointer,
    store: p.store,
    systemPrompt,
    interruptOn,
    tools: [readFileTool, updateKbTool, ...mainVersioningTools],
    subagents: [skillCodeGenerator],
  });

  logger.info('Skill builder agent created (main + skill-code-generator)');
  return agent;
}
