import { z } from 'zod';
import { UnifiedInboxChannelTypeSchema, PhaseStatusSchema, PipelineRunStatusSchema } from '../enums.schema.js';
import { MongoDbIdParamSchema, UnifiedConversationIdSchema } from '../common.schema.js';
import { RouterActionSchema, CallbackActionSchema } from './sales-assistant-pipeline-steps.schema.js';
import type { RouterAction, CallbackAction } from './sales-assistant-pipeline-steps.schema.js';
import type { UnifiedChannelContext } from '../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';

/**
 * Phase execution status
 */
export { PhaseStatusSchema } from '../enums.schema.js';

/**
 * Base phase fields shared across all phase types
 */
export const PhaseBaseSchema = z.object({
  status: PhaseStatusSchema.meta({ description: 'Phase execution status' }),
  startTime: z.number().meta({ description: 'Phase start timestamp in milliseconds' }),
  endTime: z.number().meta({ description: 'Phase end timestamp in milliseconds' }),
  durationMs: z.number().meta({ description: 'Phase duration in milliseconds' }),
  error: z.string().optional().meta({ description: 'Error message if phase failed' }),
}).meta({ ref: 'PhaseBase' });

/**
 * Router skill execution result
 */
export const RouterSkillResultSchema = z.object({
  skillId: z.string().meta({ description: 'Skill ID' }),
  skillName: z.string().meta({ description: 'Skill name' }),
  skillContent: z.string().meta({ description: 'Skill content that was executed' }),
  generatedCode: z.string().meta({ description: 'Generated deterministic code' }),
  actions: z.array(RouterActionSchema).meta({ description: 'Actions produced by the skill' }),
  durationMs: z.number().meta({ description: 'Execution duration in milliseconds' }),
  success: z.boolean().meta({ description: 'Whether the skill executed successfully' }),
  error: z.string().optional().meta({ description: 'Error message if failed' }),
}).meta({ ref: 'RouterSkillResult' });

/**
 * Callback skill execution result
 */
export const CallbackSkillResultSchema = z.object({
  skillId: z.string().meta({ description: 'Skill ID' }),
  skillName: z.string().meta({ description: 'Skill name' }),
  skillContent: z.string().meta({ description: 'Skill content that was executed' }),
  generatedCode: z.string().meta({ description: 'Generated code' }),
  actions: z.array(CallbackActionSchema).meta({ description: 'Actions produced by the skill' }),
  durationMs: z.number().meta({ description: 'Execution duration in milliseconds' }),
  success: z.boolean().meta({ description: 'Whether the skill executed successfully' }),
  error: z.string().optional().meta({ description: 'Error message if failed' }),
}).meta({ ref: 'CallbackSkillResult' });

/**
 * Attachment delivery result
 */
export const AttachmentResultSchema = z.object({
  instructionId: z.string().meta({ description: 'Instruction ID that triggered the attachment' }),
  attachmentId: z.string().meta({ description: 'Attachment ID' }),
  success: z.boolean().meta({ description: 'Whether the attachment was sent successfully' }),
  error: z.string().optional().meta({ description: 'Error message if failed' }),
}).meta({ ref: 'AttachmentResult' });

const StateValueSchema = z.unknown();

/**
 * State change entry
 */
export const StateChangeSchema = z.object({
  key: z.string().meta({ description: 'State key that changed' }),
  from: StateValueSchema.meta({ description: 'Previous state value' }),
  to: StateValueSchema.meta({ description: 'New state value' }),
}).meta({ ref: 'StateChange' });

const MetadataRecordSchema = z.record(z.string(), z.unknown());

/**
 * Order extraction phase data
 */
export const OrderExtractionPhaseSchema = PhaseBaseSchema.extend({
  input: MetadataRecordSchema.optional().meta({ description: 'Input data for order extraction' }),
  output: MetadataRecordSchema.optional().meta({ description: 'Extracted order output data' }),
  llmRunIds: z.array(MongoDbIdParamSchema).optional().meta({ description: 'LLM run IDs' }),
}).meta({ ref: 'OrderExtractionPhase' });

/**
 * Deterministic router phase data
 */
export const DeterministicRouterPhaseSchema = PhaseBaseSchema.extend({
  context: MetadataRecordSchema.optional().meta({ description: 'Router context data' }),
  instructionResults: z.array(RouterSkillResultSchema).meta({ description: 'Results from each router skill' }),
  shortCircuited: z.boolean().meta({ description: 'Whether routing was short-circuited' }),
  totalActionsProduced: z.number().meta({ description: 'Total actions produced by routing' }),
}).meta({ ref: 'DeterministicRouterPhase' });

/**
 * AI agent phase data
 */
export const AiAgentPhaseSchema = PhaseBaseSchema.extend({
  modelUsed: z.string().optional().meta({ description: 'AI model used' }),
  tokenUsage: z.object({
    prompt: z.number().meta({ description: 'Prompt tokens used' }),
    completion: z.number().meta({ description: 'Completion tokens used' }),
    total: z.number().meta({ description: 'Total tokens used' }),
  }).optional().meta({ description: 'Token usage statistics' }),
  responsePreview: z.string().optional().meta({ description: 'Preview of the agent response' }),
  llmRunIds: z.array(MongoDbIdParamSchema).optional().meta({ description: 'LLM run IDs' }),
  handoverOccurred: z.boolean().meta({ description: 'Whether handover occurred during this phase' }),
}).meta({ ref: 'AiAgentPhase' });

/**
 * Deterministic callback phase data
 */
export const DeterministicCallbackPhaseSchema = PhaseBaseSchema.extend({
  context: MetadataRecordSchema.optional().meta({ description: 'Callback context data' }),
  skillResults: z.array(CallbackSkillResultSchema).meta({ description: 'Results from each callback skill' }),
  totalActionsProduced: z.number().meta({ description: 'Total actions produced by callbacks' }),
}).meta({ ref: 'DeterministicCallbackPhase' });

/**
 * After-run phase data (attachments, state changes, handover)
 */
export const AfterRunPhaseSchema = PhaseBaseSchema.extend({
  attachmentsSent: z.array(AttachmentResultSchema).meta({ description: 'Attachments sent during after-run' }),
  stateChanges: z.array(StateChangeSchema).meta({ description: 'State changes applied' }),
  handoverOccurred: z.boolean().meta({ description: 'Whether handover occurred' }),
  handoverReason: z.string().optional().meta({ description: 'Reason for handover' }),
}).meta({ ref: 'AfterRunPhase' });

/**
 * Sales assistant run phases container
 */
export const SalesAssistantPipelineRunPhasesSchema = z.object({
  orderExtraction: OrderExtractionPhaseSchema.optional().meta({ description: 'Order extraction phase' }),
  deterministicRouter: DeterministicRouterPhaseSchema.optional().meta({ description: 'Deterministic router phase' }),
  aiAgent: AiAgentPhaseSchema.optional().meta({ description: 'AI agent phase' }),
  deterministicCallback: DeterministicCallbackPhaseSchema.optional().meta({ description: 'Deterministic callback phase' }),
  afterRun: AfterRunPhaseSchema.optional().meta({ description: 'After-run phase' }),
}).meta({ ref: 'SalesAssistantPipelineRunPhases' });

/**
 * Sales assistant run document (database model)
 */
export const SalesAssistantPipelineRunSchema = z.object({
  _id: MongoDbIdParamSchema.optional().meta({ description: 'Document ID' }),
  tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
  businessEntityId: MongoDbIdParamSchema.meta({ description: 'Business entity ID' }),
  assistantId: MongoDbIdParamSchema.meta({ description: 'Assistant ID' }),
  conversationId: UnifiedConversationIdSchema.optional().meta({ description: 'Conversation ID' }),
  channelType: UnifiedInboxChannelTypeSchema.optional().meta({ description: 'Channel type' }),
  customerMessage: z.string().optional().meta({ description: 'Customer message that triggered the run' }),
  status: PipelineRunStatusSchema.meta({ description: 'Run status' }),
  totalDurationMs: z.number().meta({ description: 'Total run duration in milliseconds' }),
  phases: SalesAssistantPipelineRunPhasesSchema.meta({ description: 'Pipeline phases' }),
  createdAt: z.date().meta({ description: 'Creation date' }),
  completedAt: z.date().optional().meta({ description: 'Completion date' }),
  deletedAt: z.date().optional().meta({ description: 'Deletion date' }),
}).meta({ ref: 'SalesAssistantPipelineRun' });

/**
 * Sales assistant run phases API response (alias of SalesAssistantPipelineRunPhasesSchema)
 */
export const SalesAssistantPipelineRunPhasesResponseSchema = SalesAssistantPipelineRunPhasesSchema;

/**
 * Sales assistant run API response (serialized with string dates for API output)
 * Accepts raw SalesAssistantPipelineRunDoc as input.
 */
export const SalesAssistantPipelineRunResponseSchema = z.object({
  _id: MongoDbIdParamSchema.meta({ description: 'Document ID' }),
  tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
  businessEntityId: MongoDbIdParamSchema.meta({ description: 'Business entity ID' }),
  assistantId: MongoDbIdParamSchema.meta({ description: 'Assistant ID' }),
  conversationId: UnifiedConversationIdSchema.optional().meta({ description: 'Conversation ID' }),
  channelType: z.string().optional().meta({ description: 'Channel type' }),
  customerMessage: z.string().optional().meta({ description: 'Customer message that triggered the run' }),
  status: PipelineRunStatusSchema.meta({ description: 'Run status' }),
  totalDurationMs: z.number().meta({ description: 'Total run duration in milliseconds' }),
  phases: SalesAssistantPipelineRunPhasesResponseSchema.meta({ description: 'Pipeline phases' }),
  createdAt: z.date().transform(d => d.toISOString()).meta({ description: 'Creation date as ISO string' }),
  completedAt: z.date().optional().transform(d => d?.toISOString()).meta({ description: 'Completion date as ISO string' }),
}).strip().meta({ ref: 'SalesAssistantPipelineRunResponse' });

/**
 * Get runs by conversation response
 */
export const GetSalesAssistantPipelineRunsByConversationResponseSchema = z.object({
  salesAssistantPipelineRuns: z.array(SalesAssistantPipelineRunResponseSchema).meta({ description: 'List of assistant pipeline runs for the conversation' }),
  conversationId: z.string().meta({ description: 'Conversation ID' }),
}).strip().meta({ ref: 'GetSalesAssistantPipelineRunsByConversationResponse' });

/**
 * Get runs by assistant response
 */
export const GetSalesAssistantPipelineRunsByAssistantResponseSchema = z.object({
  salesAssistantPipelineRuns: z.array(SalesAssistantPipelineRunResponseSchema).meta({ description: 'List of assistant pipeline runs for the assistant' }),
  assistantId: MongoDbIdParamSchema.meta({ description: 'Assistant ID' }),
}).strip().meta({ ref: 'GetSalesAssistantPipelineRunsByAssistantResponse' });

/**
 * Get runs by business entity response
 */
export const GetSalesAssistantPipelineRunsByBusinessEntityResponseSchema = z.object({
  salesAssistantPipelineRuns: z.array(SalesAssistantPipelineRunResponseSchema).meta({ description: 'List of assistant pipeline runs for the business entity' }),
  businessEntityId: MongoDbIdParamSchema.meta({ description: 'Business entity ID' }),
}).strip().meta({ ref: 'GetSalesAssistantPipelineRunsByBusinessEntityResponse' });

/**
 * Get run by ID response
 */
export const GetSalesAssistantPipelineRunByIdResponseSchema = z.object({
  salesAssistantPipelineRun: SalesAssistantPipelineRunResponseSchema.meta({ description: 'Assistant pipeline run details' }),
}).strip().meta({ ref: 'GetSalesAssistantPipelineRunByIdResponse' });

/**
 * Delete run response
 */
export const DeleteSalesAssistantPipelineRunResponseSchema = z.object({
  success: z.boolean().meta({ description: 'Whether the deletion was successful' }),
}).strip().meta({ ref: 'DeleteSalesAssistantPipelineRunResponse' });

/**
 * Delete runs by conversation response
 */
export const DeleteSalesAssistantPipelineRunsByConversationResponseSchema = z.object({
  success: z.boolean().meta({ description: 'Whether the deletion was successful' }),
  deletedCount: z.number().meta({ description: 'Number of assistant pipeline runs deleted' }),
}).strip().meta({ ref: 'DeleteSalesAssistantPipelineRunsByConversationResponse' });

/**
 * Sales assistant run statistics
 */
export const SalesAssistantPipelineRunStatsSchema = z.object({
  totalRuns: z.number().meta({ description: 'Total number of runs' }),
  completedRuns: z.number().meta({ description: 'Number of completed runs' }),
  failedRuns: z.number().meta({ description: 'Number of failed runs' }),
  averageDurationMs: z.number().meta({ description: 'Average run duration in milliseconds' }),
  averagePhasesPerRun: z.number().meta({ description: 'Average number of phases per run' }),
  routerInstructionCount: z.number().meta({ description: 'Total router instructions executed' }),
  callbackInstructionCount: z.number().meta({ description: 'Total callback instructions executed' }),
  shortCircuitCount: z.number().meta({ description: 'Number of short-circuited router executions' }),
  handoverCount: z.number().meta({ description: 'Number of handovers' }),
}).meta({ ref: 'SalesAssistantPipelineRunStats' });

/**
 * Get statistics response
 */
export const GetSalesAssistantPipelineRunStatsResponseSchema = z.object({
  stats: SalesAssistantPipelineRunStatsSchema.meta({ description: 'Aggregated statistics' }),
}).strip().meta({ ref: 'GetSalesAssistantPipelineRunStatsResponse' });

export type PhaseStatus = z.infer<typeof PhaseStatusSchema>;
export type PhaseBase = z.infer<typeof PhaseBaseSchema>;
export type RouterSkillResult = z.infer<typeof RouterSkillResultSchema>;
export type CallbackSkillResult = z.infer<typeof CallbackSkillResultSchema>;
export type AttachmentResult = z.infer<typeof AttachmentResultSchema>;
export type StateChange = z.infer<typeof StateChangeSchema>;
export type OrderExtractionPhase = z.infer<typeof OrderExtractionPhaseSchema>;
export type DeterministicRouterPhase = z.infer<typeof DeterministicRouterPhaseSchema>;
export type AiAgentPhase = z.infer<typeof AiAgentPhaseSchema>;
export type DeterministicCallbackPhase = z.infer<typeof DeterministicCallbackPhaseSchema>;
export type AfterRunPhase = z.infer<typeof AfterRunPhaseSchema>;
export type SalesAssistantPipelineRunPhases = z.infer<typeof SalesAssistantPipelineRunPhasesSchema>;
export type SalesAssistantPipelineRun = z.infer<typeof SalesAssistantPipelineRunSchema>;
export type SalesAssistantPipelineRunResponse = z.infer<typeof SalesAssistantPipelineRunResponseSchema>;
export type GetSalesAssistantPipelineRunsByConversationResponse = z.infer<typeof GetSalesAssistantPipelineRunsByConversationResponseSchema>;
export type GetSalesAssistantPipelineRunsByAssistantResponse = z.infer<typeof GetSalesAssistantPipelineRunsByAssistantResponseSchema>;
export type GetSalesAssistantPipelineRunsByBusinessEntityResponse = z.infer<typeof GetSalesAssistantPipelineRunsByBusinessEntityResponseSchema>;
export type GetSalesAssistantPipelineRunByIdResponse = z.infer<typeof GetSalesAssistantPipelineRunByIdResponseSchema>;
export type DeleteSalesAssistantPipelineRunResponse = z.infer<typeof DeleteSalesAssistantPipelineRunResponseSchema>;
export type DeleteSalesAssistantPipelineRunsByConversationResponse = z.infer<typeof DeleteSalesAssistantPipelineRunsByConversationResponseSchema>;
export type SalesAssistantPipelineRunStats = z.infer<typeof SalesAssistantPipelineRunStatsSchema>;
export type GetSalesAssistantPipelineRunStatsResponse = z.infer<typeof GetSalesAssistantPipelineRunStatsResponseSchema>;

/**
 * Deterministic router execution result.
 */
export interface RouterResult {
  actions: RouterAction[];
  skillResults: RouterSkillResult[];
  shortCircuited: boolean;
}

/**
 * Deterministic callback execution result.
 */
export interface CallbackResult {
  skillResults: CallbackSkillResult[];
}

/**
 * State change entry for observability.
 */
export interface StateChangeEntry {
  key: string;
  from: unknown;
  to: unknown;
}

/**
 * Extracted native channel context with contact/conversation data.
 */
export interface NativeChannelContext {
  channelCtx: UnifiedChannelContext;
  nativeContact: unknown;
  nativeConversation: unknown;
}
