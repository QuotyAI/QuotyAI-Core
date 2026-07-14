import { z } from 'zod';
import { CrossTenantAnalyticalEventType, DeliveryStatusSchema } from './enums.schema.js';
import { MongoDbIdParamSchema } from './common.schema.js';

export const CrossTenantAnalyticalEventTypeSchema = z.enum(CrossTenantAnalyticalEventType).meta({ ref: 'CrossTenantAnalyticalEventType' });

/**
 * Metadata for cross-tenant analytical events
 */
export const CrossTenantAnalyticalEventMetadataSchema = z.object({
  ipAddress: z.string().optional().meta({ description: 'IP address of the actor' }),
  userAgent: z.string().optional().meta({ description: 'User agent of the actor' }),
  source: z.string().optional().meta({ description: 'Source of the event' }),
}).meta({ ref: 'CrossTenantAnalyticalEventMetadata' });

/**
 * User Signed Up event payload
 */
const UserSignedUpPayloadSchema = z.object({
  userId: z.string().meta({ description: 'ID of the user who signed up' }),
  email: z.email().meta({ description: 'Email address used during signup' }),
}).meta({ ref: 'UserSignedUpPayload' });

/**
 * Business Entity Created event payload
 */
const BusinessEntityCreatedPayloadSchema = z.object({
  businessEntityId: z.string().meta({ description: 'ID of the created business entity' }),
  name: z.string().meta({ description: 'Name of the business entity' }),
}).meta({ ref: 'BusinessEntityCreatedPayload' });

/**
 * Inbox Connected event payload
 */
const InboxConnectedPayloadSchema = z.object({
  inboxId: z.string().meta({ description: 'ID of the connected inbox' }),
  channel: z.string().meta({ description: 'Channel type (e.g. chatwoot, facebook)' }),
}).meta({ ref: 'InboxConnectedPayload' });

/**
 * Assistant Deployed event payload
 */
const AssistantDeployedPayloadSchema = z.object({
  assistantId: z.string().meta({ description: 'ID of the deployed assistant' }),
  name: z.string().meta({ description: 'Name of the assistant' }),
  businessEntityId: z.string().meta({ description: 'Business entity ID the assistant belongs to' }),
}).meta({ ref: 'AssistantDeployedPayload' });

/**
 * Integration Added event payload
 */
const IntegrationAddedPayloadSchema = z.object({
  integrationType: z.string().meta({ description: 'Type of integration added' }),
  businessEntityId: z.string().optional().meta({ description: 'Business entity ID the integration was added to' }),
}).meta({ ref: 'IntegrationAddedPayload' });

/**
 * API Key Created event payload
 */
const ApiKeyCreatedPayloadSchema = z.object({
  apiKeyId: z.string().meta({ description: 'ID of the created API key' }),
  name: z.string().meta({ description: 'Name of the API key' }),
}).meta({ ref: 'ApiKeyCreatedPayload' });

/**
 * User Invited event payload
 */
const UserInvitedPayloadSchema = z.object({
  invitedUserId: z.string().meta({ description: 'ID of the invited user' }),
  email: z.email().meta({ description: 'Email of the invited user' }),
  invitedByUserId: z.string().meta({ description: 'ID of the user who sent the invitation' }),
}).meta({ ref: 'UserInvitedPayload' });

/**
 * Tenant Updated event payload
 */
const TenantUpdatedPayloadSchema = z.object({
  updatedFields: z.array(z.string()).meta({ description: 'List of tenant fields that were updated' }),
}).meta({ ref: 'TenantUpdatedPayload' });

/**
 * Discriminated union for all cross-tenant analytical event payloads
 */
const CrossTenantAnalyticalEventPayloadSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal(CrossTenantAnalyticalEventType.USER_SIGNED_UP), payload: UserSignedUpPayloadSchema }),
  z.object({ type: z.literal(CrossTenantAnalyticalEventType.BUSINESS_ENTITY_CREATED), payload: BusinessEntityCreatedPayloadSchema }),
  z.object({ type: z.literal(CrossTenantAnalyticalEventType.INBOX_CONNECTED), payload: InboxConnectedPayloadSchema }),
  z.object({ type: z.literal(CrossTenantAnalyticalEventType.ASSISTANT_DEPLOYED), payload: AssistantDeployedPayloadSchema }),
  z.object({ type: z.literal(CrossTenantAnalyticalEventType.INTEGRATION_ADDED), payload: IntegrationAddedPayloadSchema }),
  z.object({ type: z.literal(CrossTenantAnalyticalEventType.API_KEY_CREATED), payload: ApiKeyCreatedPayloadSchema }),
  z.object({ type: z.literal(CrossTenantAnalyticalEventType.USER_INVITED), payload: UserInvitedPayloadSchema }),
  z.object({ type: z.literal(CrossTenantAnalyticalEventType.TENANT_UPDATED), payload: TenantUpdatedPayloadSchema }),
]);

/**
 * Create cross-tenant analytical event request
 */
export const CreateCrossTenantAnalyticalEventSchema = z.object({
  type: CrossTenantAnalyticalEventTypeSchema.meta({ description: 'Event type' }),
  actorId: MongoDbIdParamSchema.optional().meta({ description: 'ID of the actor who triggered the event' }),
  tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
  payload: z.unknown().meta({ description: 'Event payload (validated against type-specific schema)' }),
  metadata: CrossTenantAnalyticalEventMetadataSchema.optional().meta({ description: 'Event metadata' }),
}).superRefine((data, ctx) => {
  const result = CrossTenantAnalyticalEventPayloadSchema.safeParse({
    type: data.type,
    payload: data.payload
  });

  if (!result.success) {
    result.error.issues.forEach(issue => {
      ctx.addIssue({
        ...issue,
        path: ['payload', ...issue.path.slice(1)]
      });
    });
  }
}).meta({ ref: 'CreateCrossTenantAnalyticalEvent' });

/**
 * List cross-tenant analytical events query parameters
 */
export const ListCrossTenantAnalyticalEventsSchema = z.object({
  tenantId: MongoDbIdParamSchema.optional().meta({ description: 'Filter by tenant ID' }),
  type: CrossTenantAnalyticalEventTypeSchema.optional().meta({ description: 'Filter by event type' }),
  limit: z.string().or(z.number()).optional().default(20).meta({
    description: 'Items per page (default: 20, max: 100)',
  }),
  offset: z.string().or(z.number()).optional().default(0).meta({
    description: 'Offset (default: 0)',
  }),
  startDate: z.date().optional().meta({ description: 'Filter events after this date' }),
  endDate: z.date().optional().meta({ description: 'Filter events before this date' }),
}).meta({ ref: 'ListCrossTenantAnalyticalEvents' });

/**
 * Cross-tenant analytical event subscription
 */
export const CrossTenantAnalyticalEventSubscriptionSchema = z.object({
  _id: MongoDbIdParamSchema.meta({ description: 'Subscription ID' }),
  tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
  isActive: z.boolean().meta({ description: 'Whether the subscription is active' }),
  targetInboxId: MongoDbIdParamSchema.meta({ description: 'Target inbox ID for notifications' }),
  targetConversationId: MongoDbIdParamSchema.meta({ description: 'Target conversation ID for notifications' }),
  eventTypes: z.array(CrossTenantAnalyticalEventTypeSchema).optional().meta({ description: 'Event types to subscribe to (all if omitted)' }),
  createdAt: z.date().meta({ description: 'Creation date' }),
  deletedAt: z.date().optional().meta({ description: 'Deletion date' }),
}).meta({ ref: 'CrossTenantAnalyticalEventSubscription' });

/**
 * Cross-tenant analytical event notification
 */
export const CrossTenantAnalyticalEventNotificationSchema = z.object({
  _id: MongoDbIdParamSchema.meta({ description: 'Notification ID' }),
  eventId: MongoDbIdParamSchema.meta({ description: 'Event ID that triggered the notification' }),
  subscriptionId: MongoDbIdParamSchema.meta({ description: 'Subscription ID that generated the notification' }),
  deliveryStatus: DeliveryStatusSchema.meta({ description: 'Delivery status' }),
  createdAt: z.date().meta({ description: 'Creation date' }),
}).meta({ ref: 'CrossTenantAnalyticalEventNotification' });

export type CreateCrossTenantAnalyticalEventDto = z.infer<typeof CreateCrossTenantAnalyticalEventSchema>;
export type ListCrossTenantAnalyticalEventsDto = z.infer<typeof ListCrossTenantAnalyticalEventsSchema>;
export type CrossTenantAnalyticalEventSubscriptionDto = z.infer<typeof CrossTenantAnalyticalEventSubscriptionSchema>;
export type CrossTenantAnalyticalEventNotificationDto = z.infer<typeof CrossTenantAnalyticalEventNotificationSchema>;
