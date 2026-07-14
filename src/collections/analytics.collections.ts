import { ObjectId } from 'mongodb';
import { CrossTenantAnalyticalEventType } from '../schemas/enums.schema';


export interface AnalyticalEventMessageTemplateDoc {
  eventType: CrossTenantAnalyticalEventType;
  title: string;
  description: string;
  // Template variables: {{event.payload.xxx}}, {{event.actorId}}, {{event.createdAt}}, etc.
  messageTemplate: string;
  priority?: 'low' | 'medium' | 'high';
}export interface CrossTenantAnalyticalEventNotificationDoc {
  _id: ObjectId;
  eventId: ObjectId;
  subscriptionId: ObjectId;
  deliveryStatus: 'pending' | 'delivered' | 'failed';
  createdAt: Date;
}
export interface CrossTenantAnalyticalEventSubscriptionDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  isActive: boolean;
  targetInboxId: ObjectId;
  targetConversationId: ObjectId;
  eventTypes?: CrossTenantAnalyticalEventType[];
  createdAt: Date;
  deletedAt?: Date;
}

export type CrossTenantAnalyticalEventDoc =
  UserSignedUpEventDoc |
  BusinessEntityCreatedEventDoc |
  InboxConnectedEventDoc |
  AssistantDeployedEventDoc |
  IntegrationAddedEventDoc |
  ApiKeyCreatedEventDoc |
  UserInvitedEventDoc |
  TenantUpdatedEventDoc;
export interface TenantUpdatedEventDoc extends BaseCrossTenantAnalyticalEventDoc {
  type: CrossTenantAnalyticalEventType.TENANT_UPDATED;
  payload: {
    updatedFields: string[];
  };
}
export interface UserInvitedEventDoc extends BaseCrossTenantAnalyticalEventDoc {
  type: CrossTenantAnalyticalEventType.USER_INVITED;
  payload: {
    invitedUserId: string;
    email: string;
    invitedByUserId?: string;
  };
}
export interface ApiKeyCreatedEventDoc extends BaseCrossTenantAnalyticalEventDoc {
  type: CrossTenantAnalyticalEventType.API_KEY_CREATED;
  payload: {
    apiKeyId: string;
    name: string;
  };
}
export interface IntegrationAddedEventDoc extends BaseCrossTenantAnalyticalEventDoc {
  type: CrossTenantAnalyticalEventType.INTEGRATION_ADDED;
  payload: {
    integrationType: string;
    businessEntityId?: string;
  };
}
export interface AssistantDeployedEventDoc extends BaseCrossTenantAnalyticalEventDoc {
  type: CrossTenantAnalyticalEventType.ASSISTANT_DEPLOYED;
  payload: {
    assistantId: string;
    name: string;
    businessEntityId: string;
  };
}
export interface InboxConnectedEventDoc extends BaseCrossTenantAnalyticalEventDoc {
  type: CrossTenantAnalyticalEventType.INBOX_CONNECTED;
  payload: {
    inboxId: string;
    channel: string;
  };
}
export interface BusinessEntityCreatedEventDoc extends BaseCrossTenantAnalyticalEventDoc {
  type: CrossTenantAnalyticalEventType.BUSINESS_ENTITY_CREATED;
  payload: {
    businessEntityId: string;
    name: string;
  };
}
export interface UserSignedUpEventDoc extends BaseCrossTenantAnalyticalEventDoc {
  type: CrossTenantAnalyticalEventType.USER_SIGNED_UP;
  payload: {
    userId: string;
    email: string;
  };
}
export interface BaseCrossTenantAnalyticalEventDoc {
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

