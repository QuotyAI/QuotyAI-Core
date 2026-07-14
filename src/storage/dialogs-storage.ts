import { injectable } from 'tsyringe';
import { ObjectId, Filter } from 'mongodb';
import { QuotyAIMongoDb } from '../config/database.config.js';
import {
  CuratedDialogExampleDoc,
} from '../collections/businesses.collections.js';
import {
  SalesAssistantPlaygroundTestDialogDoc,
} from '../collections/assistants.collections.js';
import { DialogQuality } from '../schemas/enums.schema.js';
import type { LlmConversationHistoryMessage } from '../schemas/common.schema.js';

export interface CuratedDialogExample {
  _id: ObjectId;
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  chatwootConversationId?: number;
  chatwootMessageIds?: number[];
  sourceBotId: ObjectId;
  content: string;
  userMessage?: string;
  alternativeUserMessage1?: string;
  alternativeUserMessage2?: string;
  alternativeUserMessage3?: string;
  agentResponse?: string;
  language?: string;
  intent?: string;
  tags: any[];
  quality: DialogQuality;
  curatorNotes?: string;
  createdAt: Date;
}

export interface PlaygroundTestDialog {
  _id: ObjectId;
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  assistantId?: ObjectId;
  name: string;
  description?: string;
  messages: LlmConversationHistoryMessage[];
  createdAt: Date;
  updatedAt?: Date;
}

export interface CuratedDialogFilter {
  tenantId: ObjectId;
  language?: string;
  tags?: string[];
  businessEntityId?: ObjectId;
  sourceBotId?: ObjectId;
  skip?: number;
  limit?: number;
}

export interface PlaygroundDialogFilter {
  tenantId: ObjectId;
  businessEntityId?: string;
  assistantId?: string;
  name?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  skip?: number;
  limit?: number;
}

@injectable()
export class DialogsStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  // ── Curated Dialogs ────────────────────────────────────

  async getCuratedDialogById(id: ObjectId, tenantId: ObjectId): Promise<CuratedDialogExampleDoc | null> {
    return this.db.curatedDialogExamplesCollection.findOne({
      _id: id,
      tenantId,
      deletedAt: { $exists: false },
    });
  }

  async getCuratedDialogsByBusinessEntity(businessEntityId: ObjectId, tenantId: ObjectId): Promise<CuratedDialogExampleDoc[]> {
    return this.db.curatedDialogExamplesCollection
      .find({
        businessEntityId,
        tenantId,
        deletedAt: { $exists: false },
      })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async countCuratedDialogsByBusinessEntity(businessEntityId: ObjectId, tenantId: ObjectId): Promise<number> {
    return this.db.curatedDialogExamplesCollection.countDocuments({
      businessEntityId,
      tenantId,
      deletedAt: { $exists: false },
    });
  }

  async createCuratedDialog(doc: CuratedDialogExampleDoc): Promise<CuratedDialogExampleDoc> {
    await this.db.curatedDialogExamplesCollection.insertOne(doc);
    return doc;
  }

  async deleteCuratedDialog(id: ObjectId, tenantId: ObjectId): Promise<boolean> {
    const result = await this.db.curatedDialogExamplesCollection.updateOne(
      { _id: id, tenantId, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async getCuratedDialogsByFilter(filter: CuratedDialogFilter): Promise<CuratedDialogExampleDoc[]> {
    const match: Record<string, unknown> = {
      tenantId: filter.tenantId,
      deletedAt: { $exists: false },
    };
    if (filter.language) match.language = filter.language;
    if (filter.tags && filter.tags.length > 0) match.tags = { $in: filter.tags };
    if (filter.businessEntityId) match.businessEntityId = filter.businessEntityId;
    if (filter.sourceBotId) match.sourceBotId = filter.sourceBotId;

    return this.db.curatedDialogExamplesCollection
      .find(match)
      .sort({ createdAt: -1 })
      .skip(filter.skip ?? 0)
      .limit(filter.limit ?? 50)
      .toArray();
  }

  // ── Playground Dialogs ─────────────────────────────────

  async getPlaygroundDialogById(id: ObjectId, tenantId: ObjectId): Promise<SalesAssistantPlaygroundTestDialogDoc | null> {
    return this.db.playgroundTestDialogsCollection.findOne({
      _id: id,
      tenantId,
      deletedAt: { $exists: false },
    });
  }

  async createPlaygroundDialog(doc: SalesAssistantPlaygroundTestDialogDoc): Promise<SalesAssistantPlaygroundTestDialogDoc> {
    await this.db.playgroundTestDialogsCollection.insertOne(doc);
    return doc;
  }

  async updatePlaygroundDialog(id: ObjectId, tenantId: ObjectId, updates: Partial<SalesAssistantPlaygroundTestDialogDoc>): Promise<boolean> {
    const result = await this.db.playgroundTestDialogsCollection.updateOne(
      { _id: id, tenantId, deletedAt: { $exists: false } },
      { $set: { ...updates, updatedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async deletePlaygroundDialog(id: ObjectId, tenantId: ObjectId): Promise<boolean> {
    const result = await this.db.playgroundTestDialogsCollection.updateOne(
      { _id: id, tenantId, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async getPlaygroundDialogsByFilter(filter: PlaygroundDialogFilter): Promise<SalesAssistantPlaygroundTestDialogDoc[]> {
    const match: Record<string, unknown> = {
      tenantId: filter.tenantId,
      deletedAt: { $exists: false },
    };
    if (filter.businessEntityId) match.businessEntityId = new ObjectId(filter.businessEntityId);
    if (filter.assistantId) match.assistantId = new ObjectId(filter.assistantId);
    if (filter.name) match.name = { $regex: filter.name, $options: 'i' };

    const sortField = filter.sortBy || 'createdAt';
    const sortOrder = filter.sortOrder === 'asc' ? 1 : -1;

    return this.db.playgroundTestDialogsCollection
      .find(match)
      .sort({ [sortField]: sortOrder })
      .skip(filter.skip ?? 0)
      .limit(filter.limit ?? 50)
      .toArray();
  }

  // Exposed for advanced aggregation queries in DialogsService
  getCuratedDialogCollection() {
    return this.db.curatedDialogExamplesCollection;
  }
}
