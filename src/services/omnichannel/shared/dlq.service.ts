import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { injectable } from 'tsyringe';
import { QueuedEvent, QueuedEventType } from './event-queue.service.js';
import { UnifiedInboxChannelType, NativeInboxChannelType, InboxBridgeType, StatelessApiChannelType } from '../../../schemas/enums.schema.js';
import { VoiceInboxChannelType } from '../../../schemas/enums.schema.js';
import { DlqStorage, DeadLetterEntry, DLQFilters, DLQStats } from '../../../storage/dlq-storage.js';

const DEFAULT_CLEANUP_DAYS = 30;
const DEFAULT_ALERT_HOURS = 1;

export type { DeadLetterEntry, DLQFilters, DLQStats };

@injectable()
export class UnifiedDLQService {
  private readonly logger = getLogger(UnifiedDLQService.name);

  constructor(private readonly dlqStorage: DlqStorage) {}

  async addToDLQ<T>(
    event: QueuedEvent<T>,
    error: Error,
    tenantId: ObjectId,
  ): Promise<string> {
    this.logger.debug(`addToDLQ called: ${event.channel} ${event.type} ${event.id}`);

    const entry: Omit<DeadLetterEntry<T>, '_id'> = {
      originalEvent: event,
      errorMessage: error.message,
      errorStack: error.stack,
      failedAt: new Date(),
      retryCount: event.retryCount,
      status: 'pending',
      channel: event.channel,
      tenantId,
      eventType: event.type,
      pageId: event.identifiers.metadata?.['pageId'] as string | undefined,
      chatId: event.identifiers.metadata?.['chatId'] as string | undefined,
      inboxId: event.identifiers.metadata?.['inboxId'] as string | undefined,
      senderId: event.identifiers.identifier,
      createdAt: new Date(),
    };

    const id = await this.dlqStorage.addToDLQ(entry);
    this.logger.warn(`Added ${event.channel}:${event.type} event ${event.id} to DLQ: ${error.message}`);
    return id;
  }

  async getEntries(filters: DLQFilters = {}): Promise<DeadLetterEntry[]> {
    return this.dlqStorage.getEntries(filters);
  }

  async getEntryById(entryId: string): Promise<DeadLetterEntry | null> {
    return this.dlqStorage.getEntryById(entryId);
  }

  async getEntriesByChannel(
    channel: UnifiedInboxChannelType,
    filters: Omit<DLQFilters, 'channel'> = {},
  ): Promise<DeadLetterEntry[]> {
    return this.getEntries({ ...filters, channel });
  }

  async retryEntry<T>(
    entryId: string,
    retryHandler: (event: QueuedEvent<T>) => Promise<boolean>,
  ): Promise<boolean> {
    const entry = await this.getEntryById(entryId);
    if (!entry) throw new Error(`DLQ entry not found: ${entryId}`);
    if (entry.status === 'resolved') throw new Error(`DLQ entry already resolved: ${entryId}`);

    await this.dlqStorage.updateEntryStatus(entryId, 'retrying');

    try {
      const success = await retryHandler(entry.originalEvent as QueuedEvent<T>);
      if (success) {
        await this.dlqStorage.updateEntryStatus(entryId, 'resolved', {
          resolvedAt: new Date(),
          resolution: 'manual_retry_success',
        });
        this.logger.info(`Successfully retried DLQ entry: ${entryId}`);
        return true;
      } else {
        await this.dlqStorage.updateEntryStatus(entryId, 'pending');
        return false;
      }
    } catch (error) {
      await this.dlqStorage.updateEntryStatus(entryId, 'pending', {
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      });
      return false;
    }
  }

  async discardEntry(entryId: string, reason: string): Promise<void> {
    const entry = await this.getEntryById(entryId);
    if (!entry) throw new Error(`DLQ entry not found: ${entryId}`);
    await this.dlqStorage.updateEntryStatus(entryId, 'discarded', {
      resolution: reason,
      resolvedAt: new Date(),
    });
    this.logger.info(`Discarded DLQ entry ${entryId}: ${reason}`);
  }

  async getStats(channel?: UnifiedInboxChannelType): Promise<DLQStats> {
    const base: Record<string, unknown> = {};
    if (channel) base.channel = channel;

    const [total, pending, retrying, resolved, discarded] = await Promise.all([
      this.dlqStorage.countDocuments(base),
      this.dlqStorage.countDocuments({ ...base, status: 'pending' }),
      this.dlqStorage.countDocuments({ ...base, status: 'retrying' }),
      this.dlqStorage.countDocuments({ ...base, status: 'resolved' }),
      this.dlqStorage.countDocuments({ ...base, status: 'discarded' }),
    ]);

    return { total, pending, retrying, resolved, discarded };
  }

  async getAllChannelStats(): Promise<Map<UnifiedInboxChannelType, DLQStats>> {
    const result = new Map<UnifiedInboxChannelType, DLQStats>();
    for (const channel of Object.values(NativeInboxChannelType) as UnifiedInboxChannelType[]) {
      result.set(channel, await this.getStats(channel));
    }
    for (const channel of Object.values(InboxBridgeType) as UnifiedInboxChannelType[]) {
      result.set(channel, await this.getStats(channel));
    }
    for (const channel of Object.values(VoiceInboxChannelType) as UnifiedInboxChannelType[]) {
      result.set(channel, await this.getStats(channel));
    }
    for (const channel of Object.values(StatelessApiChannelType) as UnifiedInboxChannelType[]) {
      result.set(channel, await this.getStats(channel));
    }
    return result;
  }

  async cleanup(olderThanDays?: number, channel?: UnifiedInboxChannelType): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - (olderThanDays || DEFAULT_CLEANUP_DAYS));

    const query: Record<string, unknown> = {
      status: { $in: ['resolved', 'discarded'] },
      resolvedAt: { $lt: cutoffDate },
    };
    if (channel) query.channel = channel;

    const count = await this.dlqStorage.deleteEntries(query);
    this.logger.info(`Cleaned up ${count} old DLQ entries`);
    return count;
  }

  async getAlertableEntries(
    olderThanHours?: number,
    channel?: UnifiedInboxChannelType,
  ): Promise<DeadLetterEntry[]> {
    const cutoffDate = new Date();
    cutoffDate.setHours(cutoffDate.getHours() - (olderThanHours || DEFAULT_ALERT_HOURS));

    const query: Record<string, unknown> = {
      status: 'pending',
      failedAt: { $lt: cutoffDate },
    };
    if (channel) query.channel = channel;

    return this.dlqStorage.getEntries({ ...query, limit: 1000 } as any);
  }

  async bulkRetry(
    filters: DLQFilters,
    retryHandler: (event: QueuedEvent) => Promise<boolean>,
  ): Promise<{ success: number; failed: number; total: number }> {
    const entries = await this.getEntries({ ...filters, status: 'pending' });
    let success = 0;
    let failed = 0;
    for (const entry of entries) {
      try {
        const result = await this.retryEntry(entry._id!.toString(), retryHandler);
        result ? success++ : failed++;
      } catch {
        failed++;
      }
    }
    return { success, failed, total: entries.length };
  }

  async bulkDiscard(filters: DLQFilters, reason: string): Promise<number> {
    const entries = await this.getEntries({ ...filters, status: 'pending' });
    let discarded = 0;
    for (const entry of entries) {
      try {
        await this.discardEntry(entry._id!.toString(), reason);
        discarded++;
      } catch {
        // skip
      }
    }
    return discarded;
  }
}
