import { ObjectId } from 'mongodb';
import { UnifiedConversationId } from './omnichannel.collections';
import type { PhaseStatus } from '../schemas/assistants/sales-assistant-pipeline-run.schema';
import { UnifiedInboxChannelType } from '../schemas/enums.schema';
import type { RunCreate } from 'langsmith/schemas';

// ── LangChain Run (official persistence format) ─────────

/**
 * MongoDB document for a single LangChain run.
 *
 * Extends `RunCreate` from `langsmith/schemas` — the official LangChain
 * persistence DTO. Stores the exact format `LangChainTracer` sends to
 * `LangSmithTracingClientInterface.createRun()`.
 *
 * The **root run** (where `parent_run_id` is absent) serves as the
 * trace session. Its `businessContext` carries tenant/entity/agent metadata.
 * Child runs inherit `tenantId` and `businessEntityId` for query convenience.
 *
 * LLM config (provider, model) is NOT stored — derived from the run's
 * `extra.metadata` at query time via `LangChainTracer`.
 *
 * @see langsmith/schemas.d.ts for `RunCreate` / `BaseRun` definitions
 * @see `MongoDBLangSmithClient` in langchain-observability.service.ts
 */
export interface LangChainRunDoc extends RunCreate {
    _id: ObjectId;
    /**
     * Business context snapshot for query convenience.
     *
     * On root runs: full context (tenant, agent type/description).
     * On child runs: minimal context (tenantId, businessEntityId).
     */
    businessContext?: {
        tenantId: ObjectId;
        businessEntityId: ObjectId;
        agentType?: string;
        agentDescription?: string;
    };
    createdAt: Date;
}

/** Input for creating a LangChain run document. Same as `LangChainRunDoc` without auto-generated fields. */
export type CreateLangChainRunInput = Omit<LangChainRunDoc, '_id' | 'createdAt'>;

// ── Pipeline Run ────────────────────────────────────────

export interface SalesAssistantPipelineRunDoc {
    _id: ObjectId;
    tenantId: ObjectId;
    businessEntityId: ObjectId;
    conversationId?: UnifiedConversationId;
    channelType?: UnifiedInboxChannelType;
    customerMessage?: string;
    status: 'running' | 'completed' | 'failed';
    totalDurationMs: number;
    phases: {
        orderExtraction?: {
            status: PhaseStatus;
            startTime: number;
            endTime: number;
            durationMs: number;
            error?: string;
            input?: Record<string, unknown>;
            output?: Record<string, unknown>;
            llmRunIds?: ObjectId[];
        };
        deterministicRouter?: {
            status: PhaseStatus;
            startTime: number;
            endTime: number;
            durationMs: number;
            error?: string;
            context?: Record<string, unknown>;
            instructionResults: Array<{
                instructionId: string;
                instructionContent: string;
                category: string;
                generatedCode: string;
                actions: unknown[];
                durationMs: number;
                success: boolean;
                error?: string;
            }>;
            shortCircuited: boolean;
            totalActionsProduced: number;
        };
        aiAgent?: {
            status: PhaseStatus;
            startTime: number;
            endTime: number;
            durationMs: number;
            error?: string;
            modelUsed?: string;
            tokenUsage?: { prompt: number; completion: number; total: number; };
            responsePreview?: string;
            llmRunIds?: ObjectId[];
            handoverOccurred: boolean;
        };
        deterministicCallback?: {
            status: PhaseStatus;
            startTime: number;
            endTime: number;
            durationMs: number;
            error?: string;
            context?: Record<string, unknown>;
            instructionResults: Array<{
                instructionId: string;
                instructionContent: string;
                category: string;
                generatedCode: string;
                actions: unknown[];
                durationMs: number;
                success: boolean;
                error?: string;
            }>;
            totalActionsProduced: number;
        };
        afterRun?: {
            status: PhaseStatus;
            startTime: number;
            endTime: number;
            durationMs: number;
            error?: string;
            attachmentsSent: Array<{
                instructionId: string;
                attachmentId: string;
                success: boolean;
                error?: string;
            }>;
            stateChanges: Array<{
                key: string;
                from: unknown;
                to: unknown;
            }>;
            handoverOccurred: boolean;
            handoverReason?: string;
        };
    };
    createdAt: Date;
    completedAt?: Date;
    deletedAt?: Date;
}
