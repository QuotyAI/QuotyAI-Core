import { injectable } from 'tsyringe';
import { ObjectId, Filter } from 'mongodb';
import { QuotyAIMongoDb } from '../config/database.config.js';
import { QueuedEvent, QueuedEventType } from '../services/omnichannel/shared/event-queue.service.js';
import { UnifiedInboxChannelType } from '../schemas/enums.schema.js';

const COLLECTION_NAME = 'unified-dlq';
const DEFAULT_LIMIT = 50;

export interface DeadLetterEntry<T = unknown> {
  _id: ObjectId;
  originalEvent: QueuedEvent<T>;
  errorMessage?: string;
  errorStack?: string;
  failedAt: Date;
  retryCount: number;
  status: 'pending' | 'retrying' | 'resolved' | 'discarded';
  channel: UnifiedInboxChannelType;
  tenantId: ObjectId;
  eventType: QueuedEventType;
  pageId?: string;
  chatId?: string;
  inboxId?: string;
  senderId: string;
  createdAt: Date;
  updatedAt?: Date;
  resolvedAt?: Date;
  resolution?: string;
}

export interface DLQFilters {
  status?: 'pending' | 'retrying' | 'resolved' | 'discarded';
  channel?: UnifiedInboxChannelType;
  tenantId?: string;
  eventType?: QueuedEventType;
  pageId?: string;
  chatId?: string;
  inboxId?: string;
  fromDate?: Date;
  toDate?: Date;
  limit?: number;
  offset?: number;
}

export interface DLQStats {
  total: number;
  pending: number;
  retrying: number;
  resolved: number;
  discarded: number;
}

@injectable()
export class DlqStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  private get collection() {
    return this.db.collection<DeadLetterEntry>(COLLECTION_NAME);
  }

  async addToDLQ(entry: Omit<DeadLetterEntry, '_id'>): Promise<string> {
    const result = await this.collection.insertOne(entry as DeadLetterEntry);
    return result.insertedId.toString();
  }

  async getEntries(filters: DLQFilters = {}): Promise<DeadLetterEntry[]> {
    const query: Filter<DeadLetterEntry> = {};
    if (filters.status) query.status = filters.status;
    if (filters.channel) query.channel = filters.channel;
    if (filters.tenantId) query.tenantId = new ObjectId(filters.tenantId);
    if (filters.eventType) query.eventType = filters.eventType;
    if (filters.pageId) query.pageId = filters.pageId;
    if (filters.chatId) query.chatId = filters.chatId;
    if (filters.inboxId) query.inboxId = filters.inboxId;
    if (filters.fromDate || filters.toDate) {
      const failedAtFilter: Filter<DeadLetterEntry['failedAt']> = {};
      if (filters.fromDate) failedAtFilter.$gte = filters.fromDate;
      if (filters.toDate) failedAtFilter.$lte = filters.toDate;
      query.failedAt = failedAtFilter as any;
    }
    return this.collection
      .find(query)
      .sort({ failedAt: -1 })
      .skip(filters.offset || 0)
      .limit(filters.limit || DEFAULT_LIMIT)
      .toArray();
  }

  async getEntryById(entryId: string): Promise<DeadLetterEntry | null> {
    return this.collection.findOne({ _id: new ObjectId(entryId) });
  }

  async updateEntryStatus(
    entryId: string,
    status: DeadLetterEntry['status'],
    extra?: Partial<Pick<DeadLetterEntry, 'errorMessage' | 'resolvedAt' | 'resolution' | 'updatedAt'>>,
  ): Promise<void> {
    await this.collection.updateOne(
      { _id: new ObjectId(entryId) },
      { $set: { status, updatedAt: new Date(), ...extra } },
    );
  }

  async deleteEntries(query: Filter<DeadLetterEntry>): Promise<number> {
    const result = await this.collection.deleteMany(query);
    return result.deletedCount;
  }

  async countDocuments(query: Filter<DeadLetterEntry>): Promise<number> {
    return this.collection.countDocuments(query);
  }
}
