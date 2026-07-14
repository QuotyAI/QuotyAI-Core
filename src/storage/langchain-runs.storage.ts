import { injectable } from 'tsyringe';
import { ObjectId, Filter } from 'mongodb';
import { QuotyAIMongoDb } from '../config/database.config.js';
import type { LangChainRunDoc } from '../collections/langchain-runs.collection.js';

export interface InsertLangChainRunInput {
    runId: string;
    traceId: string;
    parentRunId?: string;
    dottedOrder?: string;
    runType: string;
    name: string;
    inputs?: Record<string, unknown>;
    outputs?: Record<string, unknown>;
    error?: string;
    startTime: number;
    endTime?: number;
    extra?: Record<string, unknown>;
    tags?: string[];
    serialized?: Record<string, unknown>;
    events?: Array<{ name: string; time: string; kwargs?: Record<string, unknown> }>;
    rawRun?: LangChainRunDoc['rawRun'];
}

@injectable()
export class LangChainRunsStorage {
    constructor(private readonly db: QuotyAIMongoDb) {}

    async insertRun(input: InsertLangChainRunInput): Promise<LangChainRunDoc> {
        const doc: LangChainRunDoc = {
            _id: new ObjectId(),
            runId: input.runId,
            traceId: input.traceId,
            parentRunId: input.parentRunId,
            dottedOrder: input.dottedOrder,
            runType: input.runType,
            name: input.name,
            inputs: input.inputs,
            outputs: input.outputs,
            error: input.error,
            startTime: input.startTime,
            endTime: input.endTime,
            extra: input.extra,
            tags: input.tags,
            serialized: input.serialized,
            events: input.events,
            rawRun: input.rawRun,
            createdAt: new Date(),
        };
        await this.db.langChainRunsCollection.insertOne(doc);
        return doc;
    }

    async findRunsByTraceId(traceId: string): Promise<LangChainRunDoc[]> {
        return this.db.langChainRunsCollection
            .find({ traceId })
            .sort({ dottedOrder: 1 })
            .toArray();
    }

    async findRunsByTraceIdAndType(traceId: string, runType: string): Promise<LangChainRunDoc[]> {
        return this.db.langChainRunsCollection
            .find({ traceId, runType })
            .sort({ dottedOrder: 1 })
            .toArray();
    }

    async findRunByRunId(runId: string): Promise<LangChainRunDoc | null> {
        return this.db.langChainRunsCollection.findOne({ runId });
    }

    async findChildRuns(parentRunId: string): Promise<LangChainRunDoc[]> {
        return this.db.langChainRunsCollection
            .find({ parentRunId })
            .sort({ dottedOrder: 1 })
            .toArray();
    }

    async findRunsByMessageId(messageId: string): Promise<LangChainRunDoc[]> {
        return this.db.langChainRunsCollection
            .find({ 'extra.metadata.message_id': messageId })
            .sort({ createdAt: -1 })
            .toArray();
    }

    async countRunsByTraceId(traceId: string): Promise<number> {
        return this.db.langChainRunsCollection.countDocuments({ traceId });
    }

    async softDeleteByTraceId(traceId: string): Promise<number> {
        // Hard delete for now — runs are immutable once created
        const result = await this.db.langChainRunsCollection.deleteMany({ traceId });
        return result.deletedCount;
    }
}
