import { z } from 'zod';
import { MongoDbIdParamSchema } from '../common.schema';

/**
 * Notification receiver settings schema
 */
export const NotificationReceiverSettingsSchema = z.object({
    inboxBridgeId: z.string().meta({ description: 'Inbox bridge ID' }),
    chatwootConversationId: z.number().meta({ description: 'Chatwoot conversation ID' }),
}).meta({ ref: 'NotificationReceiverSettings' });

export type NotificationReceiverSettings = z.infer<typeof NotificationReceiverSettingsSchema>;

/**
 * Business Entity Management Config schema
 */
export const BusinessEntityManagementConfigSchema = z.object({
    whitelistedUserHandles: z.array(z.string()).optional().meta({ description: 'Whitelisted user handles' }),
    notifyHandoverEvents: z.boolean().optional().meta({ description: 'Notify handover events' }),
    handoverEventReceivers: z.array(NotificationReceiverSettingsSchema).optional().meta({ description: 'Handover event receivers' }),
}).meta({ ref: 'BusinessEntityManagementConfig' });

/**
 * Management Business Assistant schema
 */
export const ManagementBusinessAssistantSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Management Business Assistant ID' }),
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
    businessEntityId: MongoDbIdParamSchema.meta({ description: 'Business Entity ID' }),
    name: z.string().meta({ description: 'Assistant name' }),
    description: z.string().optional().meta({ description: 'Assistant description' }),
    preferredLanguageCode: z.string().optional().meta({ description: 'Preferred language code' }),
    isActive: z.boolean().optional().meta({ description: 'Whether assistant is active' }),
    managementConfigSnapshot: BusinessEntityManagementConfigSchema.optional().meta({ description: 'Management configuration snapshot' }),
    notificationSettings: z.array(NotificationReceiverSettingsSchema).optional().meta({ description: 'Notification settings' }),
    createdAt: z.date().meta({ description: 'Creation date', format: 'date-time' }),
    updatedAt: z.date().optional().meta({ description: 'Update date', format: 'date-time' }),
    deletedAt: z.date().optional().meta({ description: 'Deletion date', format: 'date-time' }),
}).meta({ ref: 'ManagementBusinessAssistant' });

/**
 * Update Management Business Assistant Name request schema
 */
export const UpdateManagementBusinessAssistantNameSchema = z.object({
    name: z.string().meta({ description: 'New name for the management business assistant' }),
}).meta({ ref: 'UpdateManagementBusinessAssistantName' });

/**
 * Build Management Business Assistant request schema
 */
export const BuildManagementBusinessAssistantSchema = z.object({
    inboxBridgeId: z.string().optional().meta({ description: 'Optional Chatwoot Inbox Bridge ID to reassign' }),
}).meta({ ref: 'BuildManagementBusinessAssistant' });

/**
 * Update Management Business Assistant Config request schema
 */
export const UpdateManagementBusinessAssistantConfigSchema = z.object({
    managementConfigSnapshot: BusinessEntityManagementConfigSchema,
}).meta({ ref: 'UpdateManagementBusinessAssistantConfig' });

/**
 * Update Management Assistant IsActive request schema
 */
export const UpdateManagementAssistantIsActiveSchema = z.object({
    isActive: z.boolean().meta({ description: 'Whether the assistant is active' }),
}).meta({ ref: 'UpdateManagementAssistantIsActive' });

// Type exports
export type BusinessEntityManagementConfig = z.infer<typeof BusinessEntityManagementConfigSchema>;
export type ManagementBusinessAssistant = z.infer<typeof ManagementBusinessAssistantSchema>;
export type UpdateManagementBusinessAssistantName = z.infer<typeof UpdateManagementBusinessAssistantNameSchema>;
export type BuildManagementBusinessAssistant = z.infer<typeof BuildManagementBusinessAssistantSchema>;
