import { z } from 'zod';
import {
    SalesAssistantInstructionCategorySchema,
    AssistantToneSchema,
    PitchIntensitySchema,
    HandoverSensitivitySchema,
    SendingMessageModeSchema
} from '../enums.schema.js';
import { ObjectId } from 'mongodb';
import { MongoDbIdParamSchema } from '../common.schema.js';
import { RouteActionConfigSchema } from './sales-assistant-pipeline-steps.schema.js';

/**
 * Sales Assistant User Config schema
 */
export const SalesAssistantQuickConfigSchema = z.object({
    displayBusinessName: z.string().optional().meta({ description: 'Display business name' }),
    displayAssistantName: z.string().optional().meta({ description: 'Display assistant name' }),
    impersonateHumanAssistant: z.boolean().optional().meta({ description: 'Impersonate human assistant' }),
    checkExternalAvailability: z.boolean().optional().meta({ description: 'Check external availability' }),
    canQuote: z.boolean().optional().meta({ description: 'Can quote' }),
    makeReservations: z.boolean().optional().meta({ description: 'Make reservations' }),
    provideIntroduction: z.boolean().optional().meta({ description: 'Provide introduction' }),
    tone: AssistantToneSchema.optional().meta({ description: 'Assistant tone' }),
    pitchIntensity: PitchIntensitySchema.optional().meta({ description: 'Pitch intensity' }),
    handoverSensitivity: HandoverSensitivitySchema.optional().meta({ description: 'Handover sensitivity' }),
    preferredLanguageCode: z.string().optional().meta({ description: 'Preferred language code' }),
    sendingMessageMode: SendingMessageModeSchema.optional().meta({ description: 'Sending message mode' }),
    notifyCustomerBeforeHandover: z.boolean().optional().meta({ description: 'Notify customer before handover' }),
}).meta({ ref: 'SalesAssistantQuickConfig' });

/**
 * Sales Business Assistant schema
 */
export const SalesBusinessAssistantSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Sales Business Assistant ID' }),
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
    businessEntityId: MongoDbIdParamSchema.meta({ description: 'Business Entity ID' }),
    name: z.string().meta({ description: 'Assistant name' }),
    description: z.string().optional().meta({ description: 'Assistant description' }),
    codeBaseEnvironment: z.string().optional().meta({ description: 'Code base environment to resolve skills from (e.g. "live", "next"). Defaults to "live".' }),
    buildId: MongoDbIdParamSchema.optional().meta({ description: 'Build run ID for this assistant' }),
    quickConfig: SalesAssistantQuickConfigSchema.meta({ description: 'Sales assistant quick configuration' }),
    isActive: z.boolean().meta({ description: 'Whether assistant is active' }),
    createdAt: z.date().meta({ description: 'Creation date' }),
    updatedAt: z.date().optional().meta({ description: 'Update date' }),
    deletedAt: z.date().optional().meta({ description: 'Deletion date' }),
}).strip().meta({ ref: 'SalesBusinessAssistant' });

/**
 * Build Sales Business Assistant request schema
 */
export const BuildSalesBusinessAssistantSchema = z.object({
    inboxBridgeIds: z.array(z.string()).optional().meta({ description: 'Optional list of Chatwoot Inbox Bridge IDs to reassign to the newly created assistant' }),
    assistantName: z.string().optional().meta({ description: 'Optional assistant display name to set for the newly created assistant' }),
    forceSchemaRegeneration: z.boolean().optional().meta({ description: 'Whether to force regeneration of schemas regardless of fact updates' }),
}).meta({ ref: 'BuildSalesBusinessAssistant' });

/**
 * Clone Sales Business Assistant request schema
 */
export const CloneSalesBusinessAssistantSchema = z.object({
    name: z.string().optional().meta({ description: 'Optional name for the cloned assistant. Defaults to "Copy of {original name}"' }),
}).meta({ ref: 'CloneSalesBusinessAssistant' });

/**
 * Update Sales Business Assistant Name request schema
 */
export const UpdateSalesBusinessAssistantNameSchema = z.object({
    name: z.string().min(1).meta({ description: 'The new name for the sales business assistant' }),
}).meta({ ref: 'UpdateSalesBusinessAssistantName' });

/**
 * Update Sales Business Assistant User Config request schema
 */
export const UpdateSalesBusinessAssistantUserConfigSchema = z.object({
    quickConfig: SalesAssistantQuickConfigSchema.meta({ description: 'User configuration for the sales business assistant' }),
}).meta({ ref: 'UpdateSalesBusinessAssistantUserConfig' });

/**
 * Update Sales Assistant IsActive request schema
 */
export const UpdateSalesAssistantIsActiveSchema = z.object({
    isActive: z.boolean().meta({ description: 'Whether the assistant is active' }),
}).meta({ ref: 'UpdateSalesAssistantIsActive' });

/**
 * Create Sales Assistant Instruction request schema
 */
export const CreateSalesAssistantInstructionSchema = z.object({
    content: z.string().meta({ description: 'Instruction content (condition for DETERMINISTIC_ROUTER)' }),
    category: SalesAssistantInstructionCategorySchema.optional().meta({ description: 'Instruction category (will be auto-determined if not provided)' }),
    attachmentIds: z.array(z.string()).optional().meta({ description: 'Optional list of linked attachment IDs' }),
    isActive: z.boolean().optional().default(true).meta({ description: 'Whether this instruction is active' }),
    routeActions: z.array(RouteActionConfigSchema).optional().meta({ description: 'Configured route actions (required for DETERMINISTIC_ROUTER)' }),
    generatedCode: z.string().optional().meta({ description: 'Snapshot of generated deterministic code from last assistant build' }),
}).meta({ ref: 'CreateSalesAssistantInstruction' });

/**
 * Update Sales Assistant Instruction request schema
 */
export const UpdateSalesAssistantInstructionSchema = z.object({
    content: z.string().optional().meta({ description: 'Instruction content' }),
    category: SalesAssistantInstructionCategorySchema.optional().meta({ description: 'Category for the instruction (optional for partial updates)' }),
    attachmentIds: z.array(z.string()).optional().meta({ description: 'Optional list of linked attachment IDs' }),
    isActive: z.boolean().optional().meta({ description: 'Whether this instruction is active' }),
    routeActions: z.array(RouteActionConfigSchema).optional().meta({ description: 'Configured route actions (required for DETERMINISTIC_ROUTER)' }),
    generatedCode: z.string().optional().meta({ description: 'Snapshot of generated deterministic code from last assistant build' }),
}).meta({ ref: 'UpdateSalesAssistantInstruction' });

/**
 * Sales Assistant Instruction schema
 */
export const SalesAssistantInstructionSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Instruction ID', format: 'uuid' }),
    businessEntityId: MongoDbIdParamSchema.meta({ description: 'Business Entity ID', format: 'uuid' }),
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
    content: z.string().optional().meta({ description: 'Instruction content' }),
    category: SalesAssistantInstructionCategorySchema.meta({ description: 'Instruction category' }),
    isActive: z.boolean().optional().meta({ description: 'Whether instruction is active' }),
    attachmentIds: z.array(z.string()).optional().meta({ description: 'Linked attachment IDs' }),
    routeActions: z.array(RouteActionConfigSchema).optional().meta({ description: 'Configured route actions' }),
    generatedCode: z.string().optional().meta({ description: 'Snapshot of generated deterministic code from last assistant build' }),
    createdAt: z.date().meta({ description: 'Creation date', format: 'date-time' }),
    updatedAt: z.date().optional().meta({ description: 'Update date', format: 'date-time' }),
    deletedAt: z.date().optional().meta({ description: 'Deletion date', format: 'date-time' }),
}).strip().meta({ ref: 'SalesAssistantInstruction' });

export type SalesAssistantQuickConfig = z.infer<typeof SalesAssistantQuickConfigSchema>;
export type SalesBusinessAssistant = z.infer<typeof SalesBusinessAssistantSchema>;
export type BuildSalesBusinessAssistant = z.infer<typeof BuildSalesBusinessAssistantSchema>;
export type CloneSalesBusinessAssistant = z.infer<typeof CloneSalesBusinessAssistantSchema>;
export type UpdateSalesBusinessAssistantName = z.infer<typeof UpdateSalesBusinessAssistantNameSchema>;
export type UpdateSalesBusinessAssistantUserConfig = z.infer<typeof UpdateSalesBusinessAssistantUserConfigSchema>;
export type UpdateSalesAssistantIsActive = z.infer<typeof UpdateSalesAssistantIsActiveSchema>;
export type CreateSalesAssistantInstruction = z.infer<typeof CreateSalesAssistantInstructionSchema>;
export type UpdateSalesAssistantInstruction = z.infer<typeof UpdateSalesAssistantInstructionSchema>;
export type SalesAssistantInstructionDto = z.infer<typeof SalesAssistantInstructionSchema>;

export const BacktraceCalculationStepSchema: z.ZodType<{
    operation: string;
    description: string;
    subTasks?: unknown[];
}> = z.lazy(() => z.object({
    operation: z.string().meta({ description: 'Operation performed' }),
    description: z.string().meta({ description: 'Description of the operation' }),
    subTasks: z.array(BacktraceCalculationStepSchema).optional().meta({ description: 'Sub-tasks if any' }),
})).meta({ ref: 'BacktraceCalculationStep' });

export const QuoteErrorSchema = z.object({
    code: z.string().meta({ description: 'Error code' }),
    message: z.string().meta({ description: 'Error message' }),
}).meta({ ref: 'QuoteError' });

export const QuoteResultSchema = z.object({
    total: z.number().optional().meta({ description: 'Total price' }),
    pricingCalculationBacktrace: z.any().optional().meta({ description: 'Pricing calculation backtrace' }),
    errors: z.array(QuoteErrorSchema).optional().meta({ description: 'Quote errors' }),
}).meta({ ref: 'QuoteResult' });

export const SalesAssistantConversationStateSchema = z.object({
    latestCustomerOrderInputParameters: z.record(z.string(), z.unknown()).optional().meta({ description: 'Latest customer order input parameters' })
    // handoverState removed. handoverState is part of conversation routing, not sales assistant. it applied even before sales assistant is triggered
}).meta({ ref: 'SalesAssistantConversationState' });
export type SalesAssistantConversationState = z.infer<typeof SalesAssistantConversationStateSchema>;

// ──────────────────────────────────────────────────
// Pipeline result types (moved from pipeline-types.ts)
// ──────────────────────────────────────────────────

/**
 * Result of a pipeline run — returned by both internal phases and public callers.
 */
export interface SalesAssistantAgentRunResult {
  messages: string[];
  attachmentsInstructionsIdsToSend?: string[];
  handoverOccurred: boolean;
  conversationState?: SalesAssistantConversationState;
  assistantPipelineRunId: ObjectId;
}

/**
 * Instruction metadata map (id → content).
 */
export type InstructionContentMap = Map<string, string>;