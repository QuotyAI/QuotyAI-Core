import { ObjectId } from 'mongodb';
import { UnifiedConversationId } from './omnichannel.collections';
import type { PhaseStatus } from '../schemas/assistants/sales-assistant-pipeline-run.schema';
import { LLMAgentId, LLMProvider, UnifiedInboxChannelType } from '../schemas/enums.schema';
import { LlmSelectionStrategy } from './byok.collections';
import { Run } from '@langchain/core/tracers/base';

export interface LangchainObservabilityRunDoc {
    _id: ObjectId;
    tenantId: ObjectId;
    businessEntityId: ObjectId;
    llmAgentId: LLMAgentId;
    llmAgentDescription?: string;
    llmProvider?: LLMProvider;
    llmModel?: string;
    llmBaseUrl?: string;
    llmSelectionStrategy?: LlmSelectionStrategy;
    llmModelConfigCount?: number;
    llmModelConfigId?: ObjectId;
    llmOverrideId?: ObjectId;
    correlationConversationId?: UnifiedConversationId;
    assistantPipelineRunId?: ObjectId;
    assistantBuildId?: ObjectId;
    langchainRunId: string;
    traceId?: string;
    langchainRawRun: Run;
    createdAt: Date;
    deletedAt?: Date;
}

export interface SalesAssistantPipelineRunDoc {
    _id: ObjectId;
    tenantId: ObjectId;
    businessEntityId: ObjectId;
    assistantId: ObjectId;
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

export type LangchainObservabilityContext = Omit<LangchainObservabilityRunDoc, 'langchainRawRun' | 'createdAt'>;
export type LangchainObservabilityContextWithoutLangchainRunId = Omit<LangchainObservabilityContext, 'langchainRunId'>;

