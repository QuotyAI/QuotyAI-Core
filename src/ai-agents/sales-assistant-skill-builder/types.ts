import type { ObjectId } from 'mongodb';
import type { LangchainInitModelConfigDoc } from '../../collections/byok.collections.js';
import type { BusinessEntityDoc } from '../../collections/businesses.collections.js';
import type { AiOfferingsJsonSchemaGenerationAgentService } from './subagent-tools/offerings/ai-offerings-json-schema-generation.agent.js';
import type { AiOrderJsonSchemaGenerationAgentService } from './subagent-tools/orders/ai-order-json-schema-generation.agent.js';
import type { AiOrderParameterValidationGenerationAgentService } from './subagent-tools/orders/ai-order-validation-function-generation.agent.js';
import type { AiPricingFormulaGenerationAgentService } from './subagent-tools/functions/ai-pricing-formula-generation.agent.js';
import type { AiSchedulingTransformationFunctionGenerationAgentService } from './subagent-tools/functions/ai-scheduling-transformation-function-generation.agent.js';
import type { AiConditionalPromptGenerationAgentService } from './subagent-tools/instructions/ai-conditional-prompt-generation.agent.js';
import type { AiDeterministicCallbackGenerationAgentService } from './subagent-tools/instructions/ai-deterministic-callback-generation.agent.js';
import type { AiDeterministicRouterGenerationAgentService } from './subagent-tools/instructions/ai-deterministic-router-generation.agent.js';
import type { AiInstructionToolFunctionGenerationAgentService } from './subagent-tools/instructions/ai-instruction-tool-function-generation.agent.js';
import type { SalesAssistantSkillBuilderSkillFileBackend } from './sales-assistant-skill-builder-skill-file-backend.js';
import type { SkillMetadataService } from '../../storage/codebase/skill-metadata.service.js';
import type { MongoDBSaver } from '@langchain/langgraph-checkpoint-mongodb';
import type { BaseStore } from '@langchain/langgraph';
import type { DeepAgentRunMode } from '../../schemas/enums.schema.js';

export interface SkillFileEntry {
  path: string;
}

export interface SkillFrontmatter {
  name?: string;
  description?: string;
  locked_by?: string;
}

export interface SkillFileReadResult {
  content?: string | Uint8Array;
  error?: string;
}

export interface SkillFileWriteResult {
  error?: string;
}

export interface SkillFileBackend {
  read: (path: string) => Promise<SkillFileReadResult>;
  write: (path: string, content: string) => Promise<SkillFileWriteResult>;
  edit: (filePath: string, oldString: string, newString: string, replaceAll?: boolean) => Promise<SkillFileWriteResult | any>;
}

export interface FileTreeEntry {
  path: string;
  isDir: boolean;
}

export interface GradeCriterion {
  name: string;
  passed: boolean;
  gap?: string;
}

export interface GradeCascadeResult {
  result: 'satisfied' | 'needs_revision';
  criteria: GradeCriterion[];
  explanation: string;
}

export interface UpdateKbParams {
  filePath: string;
  mode: 'edit' | 'write';
  oldString?: string;
  newString?: string;
  replaceAll?: boolean;
  content?: string;
  changeType?: 'major' | 'minor' | 'patch';
  dependencies?: Record<string, string>;
}

export interface UpdateKbResult {
  fileUpdated: boolean;
  filePath: string;
  skillName: string;
  version: string;
  changeType: 'major' | 'minor' | 'patch';
  staleSkills: string[];
  dirtySkills: string[];
  nextStep: string;
}

/** @deprecated Use UpdateKbParams */
export type UpdateSkillParams = UpdateKbParams & {
  skillName?: string;
  version?: string;
};

/** @deprecated Use UpdateKbResult */
export type UpdateSkillResult = Pick<UpdateKbResult, 'fileUpdated' | 'version' | 'staleSkills'>;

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
