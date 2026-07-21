// ─── Agent (main agent, skill-code-generator subagent, factory, backend) ──────
export { buildSalesAssistantSkillBuilderDeepAgent } from './sales-assistant-skill-builder-deep-agent.js';
export type { SalesAssistantSkillBuilderBuildAgentParams, CodeGenerationServices } from './sales-assistant-skill-builder-deep-agent.js';
export { SalesAssistantSkillBuilderIntentClassifier } from './sales-assistant-skill-builder-intent-classifier.js';
export type { SalesAssistantSkillBuilderIntentClassification } from '../../schemas/enums.schema.js';
export { SalesAssistantSkillBuilderSkillFileBackend } from './sales-assistant-skill-builder-skill-file-backend.js';
export {
  buildSkillCodeGeneratorSubAgent,
  SKILL_CODE_GENERATOR_NAME,
  skillCodeGeneratorResultSchema,
} from './subagents/skill-code-generator.js';
export type { SkillCodeGeneratorResult } from './subagents/skill-code-generator.js';

// ─── Pattern Skills ───────────────────────────────────────────────────────────
// Pattern SKILL.md files at ./patterns/ — reference docs for the main agent.

// ─── Re-exports from correct project locations ────────────────────────────────
export { SalesAssistantSkillBuilderLangChainProtocolService } from '../../services/assistants/sales-assistant-skill-builder-langchain-protocol.service.js';
export type {
  SalesAssistantSkillBuilderDeepAgentThreadConfig,
  SalesAssistantSkillBuilderDecision,
  SalesAssistantSkillBuilderInterrupt,
  SalesAssistantSkillBuilderInterruptAction,
} from '../../services/assistants/sales-assistant-skill-builder-langchain-protocol.service.js';

// ─── Skill Metadata ──────────────────────────────────────────────────────────
export { SkillMetadataService } from '../../storage/codebase/skill-metadata.service.js';
export type { SkillChangeType, BumpSkillVersionResult } from '../../storage/codebase/skill-metadata.service.js';

// ─── Legacy subagent tools (still used by code generation services) ───────────
export { buildDeleteSalesAssistantSkillFileTool } from './subagent-tools/delete-sales-assistant-skill-file-tool.js';
export { SkillNodeLoader, LOCKED_SKILL_NAMES } from '../../schemas/enums.schema.js';
