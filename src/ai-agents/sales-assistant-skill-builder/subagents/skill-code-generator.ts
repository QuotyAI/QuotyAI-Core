/**
 * skill-code-generator subagent — regenerates schemas/scripts from updated KB docs.
 */
import { z } from 'zod';
import type { ObjectId } from 'mongodb';
import type { SubAgent } from 'deepagents';
import { createCodeInterpreterMiddleware } from '@langchain/quickjs';
import type { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';
import type { BusinessEntityDoc } from '../../../collections/businesses.collections.js';
import type { CodeGenerationServices, SkillFileBackend } from '../types.js';
import type { SkillMetadataService } from '../../../storage/codebase/skill-metadata.service.js';
import { buildSkillFileReadTool } from '../tools/kb-tools.js';
import { buildWriteResourceTool } from '../tools/resource-tools.js';
import { buildCodeGenerationTools } from '../tools/code-gen-tools.js';
import { buildCodegenVersioningTools } from '../tools/versioning-tools.js';
import {
  CODEGEN_SYSTEM_PROMPT,
  CODE_INTERPRETER_SYSTEM_PROMPT,
  CODEGEN_PTC_TOOL_NAMES,
} from '../prompts/codegen-system-prompt.js';

export const SKILL_CODE_GENERATOR_NAME = 'skill-code-generator';

export const skillCodeGeneratorResultSchema = z.object({
  result: z.enum(['satisfied', 'needs_revision', 'blocked']),
  regenerated: z.array(z.string()).describe('Skill names whose resources were regenerated'),
  remainingDirty: z.array(z.string()).describe('Skills still dirty after this run'),
  summary: z.string().describe('Short human-readable summary for the parent agent'),
  gaps: z.array(z.string()).optional().describe('Remaining rubric gaps or blockers'),
});

export type SkillCodeGeneratorResult = z.infer<typeof skillCodeGeneratorResultSchema>;

export interface BuildSkillCodeGeneratorParams {
  backend: SkillFileBackend;
  skillMetadata: SkillMetadataService;
  stagingAreaId: ObjectId;
  codeGenServices: CodeGenerationServices;
  llmConfig: LangchainInitModelConfigDoc;
  businessEntityId: ObjectId;
  tenantId: ObjectId;
  businessEntity: BusinessEntityDoc;
}

export function buildSkillCodeGeneratorSubAgent(p: BuildSkillCodeGeneratorParams): SubAgent {
  const readFileTool = buildSkillFileReadTool(p.backend);
  const writeResourceTool = buildWriteResourceTool(p.backend);
  const codeGenTools = buildCodeGenerationTools(
    p.codeGenServices,
    p.llmConfig,
    p.businessEntityId,
    p.tenantId,
    p.businessEntity,
  );
  const versioningTools = buildCodegenVersioningTools(p.skillMetadata, p.stagingAreaId);

  return {
    name: SKILL_CODE_GENERATOR_NAME,
    description:
      'Regenerates skill resources (schemas, scripts, tools, config) from updated skill.md/reference.md. ' +
      'Call AFTER all knowledge edits for the turn when get_skill_status shows dirty skills. ' +
      'Do not use for Q&A or editing knowledge docs.',
    systemPrompt: CODEGEN_SYSTEM_PROMPT,
    tools: [readFileTool, writeResourceTool, ...codeGenTools, ...versioningTools] as never[],
    middleware: [
      createCodeInterpreterMiddleware({
        ptc: [...CODEGEN_PTC_TOOL_NAMES],
        systemPrompt: CODE_INTERPRETER_SYSTEM_PROMPT,
        // Cascade orchestration scripts may call many generate_* tools sequentially
        executionTimeoutMs: 120_000,
        maxPtcCalls: 512,
      }),
    ],
    responseFormat: skillCodeGeneratorResultSchema,
  };
}
