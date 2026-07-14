import { injectable } from 'tsyringe';
import { ObjectId, Filter } from 'mongodb';
import { QuotyAIMongoDb } from '../config/database.config.js';
import {
  BaseCrossTenantAnalyticalEventDoc,
  CrossTenantAnalyticalEventDoc,
  CrossTenantAnalyticalEventNotificationDoc,
  CrossTenantAnalyticalEventSubscriptionDoc,
} from '../collections/analytics.collections.js';
import { CrossTenantAnalyticalEventType } from '../schemas/enums.schema.js';

export interface AnalyticalEvent {
  _id: ObjectId;
  type: CrossTenantAnalyticalEventType;
  actorId?: ObjectId;
  tenantId: ObjectId;
  createdAt: Date;
  metadata?: {
    ipAddress?: string;
    userAgent?: string;
    source?: string;
  };
}

export interface AnalyticalEventSubscription {
  _id: ObjectId;
  tenantId: ObjectId;
  isActive: boolean;
  targetInboxId: ObjectId;
  targetConversationId: ObjectId;
  eventTypes?: CrossTenantAnalyticalEventType[];
  createdAt: Date;
}

export interface AnalyticalEventNotification {
  _id: ObjectId;
  eventId: ObjectId;
  subscriptionId: ObjectId;
  deliveryStatus: 'pending' | 'delivered' | 'failed';
  createdAt: Date;
}

export interface ListEventsFilter {
  tenantId?: ObjectId;
  type?: CrossTenantAnalyticalEventType;
  startDate?: Date;
  endDate?: Date;
}


@injectable()
export class AnalyticsStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  async createEvent(doc: CrossTenantAnalyticalEventDoc): Promise<CrossTenantAnalyticalEventDoc> {
    await this.db.crossTenantAnalyticalEventsCollection.insertOne(doc);
    return doc;
  }

  async getEventById(eventId: ObjectId): Promise<CrossTenantAnalyticalEventDoc | null> {
    return this.db.crossTenantAnalyticalEventsCollection.findOne({ _id: eventId });
  }

  async listEvents(filter: ListEventsFilter, limit: number, offset: number): Promise<CrossTenantAnalyticalEventDoc[]> {
    const query: Filter<CrossTenantAnalyticalEventDoc> = {};
    if (filter.tenantId) query.tenantId = filter.tenantId;
    if (filter.type) query.type = filter.type;
    if (filter.startDate || filter.endDate) {
      query.createdAt = {};
      if (filter.startDate) query.createdAt.$gte = filter.startDate;
      if (filter.endDate) query.createdAt.$lte = filter.endDate;
    }
    return this.db.crossTenantAnalyticalEventsCollection
      .find(query)
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .toArray();
  }

  async countEvents(filter: ListEventsFilter): Promise<number> {
    const query: Filter<CrossTenantAnalyticalEventDoc> = {};
    if (filter.tenantId) query.tenantId = filter.tenantId;
    if (filter.type) query.type = filter.type;
    if (filter.startDate || filter.endDate) {
      query.createdAt = {};
      if (filter.startDate) query.createdAt.$gte = filter.startDate;
      if (filter.endDate) query.createdAt.$lte = filter.endDate;
    }
    return this.db.crossTenantAnalyticalEventsCollection.countDocuments(query);
  }

  async createSubscription(doc: CrossTenantAnalyticalEventSubscriptionDoc): Promise<CrossTenantAnalyticalEventSubscriptionDoc> {
    await this.db.crossTenantAnalyticalEventSubscriptionsCollection.insertOne(doc);
    return doc;
  }

  async findSubscriptionsByTenant(tenantId: ObjectId): Promise<CrossTenantAnalyticalEventSubscriptionDoc[]> {
    return this.db.crossTenantAnalyticalEventSubscriptionsCollection
      .find({ tenantId, deletedAt: { $exists: false } })
      .toArray();
  }

  async findSubscriptionById(subscriptionId: ObjectId): Promise<CrossTenantAnalyticalEventSubscriptionDoc | null> {
    return this.db.crossTenantAnalyticalEventSubscriptionsCollection.findOne({ _id: subscriptionId, deletedAt: { $exists: false } });
  }

  async updateSubscription(subscriptionId: ObjectId, updates: Partial<CrossTenantAnalyticalEventSubscriptionDoc>): Promise<boolean> {
    const result = await this.db.crossTenantAnalyticalEventSubscriptionsCollection.updateOne(
      { _id: subscriptionId, deletedAt: { $exists: false } },
      { $set: updates },
    );
    return result.modifiedCount > 0;
  }

  async deleteSubscription(subscriptionId: ObjectId): Promise<boolean> {
    const result = await this.db.crossTenantAnalyticalEventSubscriptionsCollection.updateOne(
      { _id: subscriptionId, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async createNotification(doc: CrossTenantAnalyticalEventNotificationDoc): Promise<CrossTenantAnalyticalEventNotificationDoc> {
    await this.db.crossTenantAnalyticalEventNotificationsCollection.insertOne(doc);
    return doc;
  }

  async findNotificationsByEventId(eventId: ObjectId): Promise<CrossTenantAnalyticalEventNotificationDoc[]> {
    return this.db.crossTenantAnalyticalEventNotificationsCollection.find({ eventId }).toArray();
  }

  async updateNotificationStatus(notificationId: ObjectId, deliveryStatus: 'pending' | 'delivered' | 'failed'): Promise<boolean> {
    const result = await this.db.crossTenantAnalyticalEventNotificationsCollection.updateOne(
      { _id: notificationId },
      { $set: { deliveryStatus } },
    );
    return result.modifiedCount > 0;
  }

}
