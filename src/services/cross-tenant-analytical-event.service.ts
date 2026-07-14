import { injectable } from 'tsyringe';
import { Filter, ObjectId } from 'mongodb';
import { getLogger } from '@logtape/logtape';
import { AnalyticsStorage } from '../storage/analytics-storage.js';
import { CrossTenantAnalyticalEventDoc } from '../collections/analytics.collections.js';
import { CrossTenantAnalyticalEventType } from '../schemas/enums.schema.js';
import { ListCrossTenantAnalyticalEventsDto } from '../schemas/cross-tenant-analytical-events.schema.js';
import { CrossTenantAnalyticalEventNotificationService } from './cross-tenant-analytical-event-notification.service.js';

type CrossTenantAnalyticalEventPayload<T extends CrossTenantAnalyticalEventType> =
  Extract<CrossTenantAnalyticalEventDoc, { type: T }>['payload'];

interface CrossTenantAnalyticalEventMetadata {
  ipAddress?: string;
  userAgent?: string;
  source?: string;
}

interface CrossTenantAnalyticalEventDateFilter {
  $gte?: Date;
  $lte?: Date;
}

@injectable()
export class CrossTenantAnalyticalEventService {
  private readonly logger = getLogger(CrossTenantAnalyticalEventService.name);

  constructor(
    private readonly analyticsStorage: AnalyticsStorage,
    private readonly eventNotificationService: CrossTenantAnalyticalEventNotificationService
  ) {}

  async createEvent<TType extends CrossTenantAnalyticalEventType>(
    type: TType,
    payload: CrossTenantAnalyticalEventPayload<TType>,
    tenantId: ObjectId,
    actorId?: ObjectId,
    metadata?: CrossTenantAnalyticalEventMetadata
  ): Promise<Extract<CrossTenantAnalyticalEventDoc, { type: TType }>> {
    let parsedActorId: ObjectId | undefined;
    if (actorId) {
      if (!ObjectId.isValid(actorId)) {
        throw new Error(`Invalid actorId: ${actorId}`);
      }
      parsedActorId = new ObjectId(actorId);
    }

    if (!ObjectId.isValid(tenantId)) {
      throw new Error(`Invalid tenantId: ${tenantId}`);
    }

    const event = {
      _id: new ObjectId(),
      type,
      actorId: parsedActorId,
      tenantId,
      createdAt: new Date(),
      payload,
      metadata,
    } as CrossTenantAnalyticalEventDoc;

    await this.analyticsStorage.createEvent(event);
    this.logger.debug('Created cross tenant analytical event', { eventId: event._id.toString(), type: event.type });
    this.eventNotificationService.processEvent(event);

    return event as Extract<CrossTenantAnalyticalEventDoc, { type: TType }>;
  }

  async getEventById(eventId: string): Promise<CrossTenantAnalyticalEventDoc | null> {
    if (!ObjectId.isValid(eventId)) {
      return null;
    }
    return this.analyticsStorage.getEventById(new ObjectId(eventId));
  }

  async listEvents(filters: ListCrossTenantAnalyticalEventsDto): Promise<CrossTenantAnalyticalEventDoc[]> {
    let limit = typeof filters.limit === 'string' ? parseInt(filters.limit, 10) : filters.limit;
    let offset = typeof filters.offset === 'string' ? parseInt(filters.offset, 10) : filters.offset;

    if (isNaN(limit) || limit <= 0) {
      limit = 20;
    }
    if (limit > 100) {
      limit = 100;
    }
    if (isNaN(offset) || offset < 0) {
      offset = 0;
    }

    return this.analyticsStorage.listEvents({
      tenantId: filters.tenantId ? new ObjectId(filters.tenantId) : undefined,
      type: filters.type as CrossTenantAnalyticalEventType,
      startDate: filters.startDate ? new Date(filters.startDate) : undefined,
      endDate: filters.endDate ? new Date(filters.endDate) : undefined,
    }, limit, offset);
  }

  async countEvents(filters: Omit<ListCrossTenantAnalyticalEventsDto, 'limit' | 'offset'>): Promise<number> {
    return this.analyticsStorage.countEvents({
      tenantId: filters.tenantId ? new ObjectId(filters.tenantId) : undefined,
      type: filters.type as CrossTenantAnalyticalEventType,
      startDate: filters.startDate ? new Date(filters.startDate) : undefined,
      endDate: filters.endDate ? new Date(filters.endDate) : undefined,
    });
  }
}
