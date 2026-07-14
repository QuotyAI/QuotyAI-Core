import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { QuotyAIMongoDb } from '../config/database.config.js';
import type { TraceSessionDoc, TraceSessionAgentType } from '../collections/trace-sessions.collection.js';
import type { UnifiedConversationId } from '../collections/omnichannel.collections.js';
import type { LLMProvider } from '../schemas/enums.schema.js';
import type { LlmSelectionStrategy } from '../collections/byok.collections.js';

export interface CreateTraceSessionInput {
    tenantId: ObjectId;
    businessEntityId: ObjectId;
    agentType: TraceSessionAgentType;
    agentId?: ObjectId;
    agentDescription?: string;
    rootRunId: string;
    traceId: string;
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
    threadId?: string;
}

@injectable()
export class TraceSessionsStorage {
    constructor(private readonly db: QuotyAIMongoDb) {}

    async createSession(input: CreateTraceSessionInput): Promise<TraceSessionDoc> {
        const doc: TraceSessionDoc = {
            _id: new ObjectId(),
            tenantId: input.tenantId,
            businessEntityId: input.businessEntityId,
            agentType: input.agentType,
            agentId: input.agentId,
            agentDescription: input.agentDescription,
            rootRunId: input.rootRunId,
            traceId: input.traceId,
            llmProvider: input.llmProvider,
            llmModel: input.llmModel,
            llmBaseUrl: input.llmBaseUrl,
            llmSelectionStrategy: input.llmSelectionStrategy,
            llmModelConfigCount: input.llmModelConfigCount,
            llmModelConfigId: input.llmModelConfigId,
            llmOverrideId: input.llmOverrideId,
            correlationConversationId: input.correlationConversationId,
            assistantPipelineRunId: input.assistantPipelineRunId,
            assistantBuildId: input.assistantBuildId,
            threadId: input.threadId,
            status: 'running',
            startTime: Date.now(),
            createdAt: new Date(),
        };
        await this.db.traceSessionsCollection.insertOne(doc);
        return doc;
    }

    async updateSession(traceId: string, updates: Partial<Pick<TraceSessionDoc, 'status' | 'endTime' | 'deletedAt'>>): Promise<boolean> {
        const result = await this.db.traceSessionsCollection.updateOne(
            { traceId, deletedAt: { $exists: false } },
            { $set: updates },
        );
        return result.modifiedCount > 0;
    }

    async findSessionByTraceId(traceId: string): Promise<TraceSessionDoc | null> {
        return this.db.traceSessionsCollection.findOne({
            traceId,
            deletedAt: { $exists: false },
        });
    }

    async findSessionByRootRunId(rootRunId: string): Promise<TraceSessionDoc | null> {
        return this.db.traceSessionsCollection.findOne({
            rootRunId,
            deletedAt: { $exists: false },
        });
    }

    async findSessionsByBusinessEntity(
        tenantId: ObjectId,
        businessEntityId: ObjectId,
        options?: { limit?: number; before?: Date },
    ): Promise<TraceSessionDoc[]> {
        const query: Record<string, unknown> = {
            tenantId,
            businessEntityId,
            deletedAt: { $exists: false },
        };
        if (options?.before) {
            query.createdAt = { $lt: options.before };
        }
        return this.db.traceSessionsCollection
            .find(query)
            .sort({ createdAt: -1 })
            .limit(options?.limit ?? 50)
            .toArray();
    }

    async findSessionsByConversation(
        tenantId: ObjectId,
        conversationId: string,
        options?: { limit?: number; before?: Date },
    ): Promise<TraceSessionDoc[]> {
        const query: Record<string, unknown> = {
            tenantId,
            'correlationConversationId.value': conversationId,
            deletedAt: { $exists: false },
        };
        if (options?.before) {
            query.createdAt = { $lt: options.before };
        }
        return this.db.traceSessionsCollection
            .find(query)
            .sort({ createdAt: -1 })
            .limit(options?.limit ?? 50)
            .toArray();
    }

    async findSessionByPipelineRunId(pipelineRunId: ObjectId): Promise<TraceSessionDoc | null> {
        return this.db.traceSessionsCollection.findOne({
            assistantPipelineRunId: pipelineRunId,
            deletedAt: { $exists: false },
        });
    }

    async findSessionsByThreadId(threadId: string): Promise<TraceSessionDoc[]> {
        return this.db.traceSessionsCollection
            .find({ threadId, deletedAt: { $exists: false } })
            .sort({ createdAt: -1 })
            .toArray();
    }

    async findSessionsByBuildId(
        tenantId: ObjectId,
        buildId: ObjectId,
        options?: { limit?: number; before?: Date },
    ): Promise<TraceSessionDoc[]> {
        const query: Record<string, unknown> = {
            tenantId,
            assistantBuildId: buildId,
            deletedAt: { $exists: false },
        };
        if (options?.before) {
            query.createdAt = { $lt: options.before };
        }
        return this.db.traceSessionsCollection
            .find(query)
            .sort({ createdAt: -1 })
            .limit(options?.limit ?? 50)
            .toArray();
    }

    async findSessionsByAgentType(
        tenantId: ObjectId,
        businessEntityId: ObjectId,
        agentType: string,
        options?: { limit?: number; before?: Date },
    ): Promise<TraceSessionDoc[]> {
        const query: Record<string, unknown> = {
            tenantId,
            businessEntityId,
            agentType,
            deletedAt: { $exists: false },
        };
        if (options?.before) {
            query.createdAt = { $lt: options.before };
        }
        return this.db.traceSessionsCollection
            .find(query)
            .sort({ createdAt: -1 })
            .limit(options?.limit ?? 50)
            .toArray();
    }

    async softDelete(traceId: string): Promise<boolean> {
        const result = await this.db.traceSessionsCollection.updateOne(
            { traceId },
            { $set: { deletedAt: new Date() } },
        );
        return result.matchedCount > 0;
    }

    async softDeleteByConversation(tenantId: ObjectId, conversationId: string): Promise<number> {
        const result = await this.db.traceSessionsCollection.updateMany(
            { tenantId, 'correlationConversationId.value': conversationId, deletedAt: { $exists: false } },
            { $set: { deletedAt: new Date() } },
        );
        return result.modifiedCount;
    }
}
