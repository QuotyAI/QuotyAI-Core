import { z } from 'zod';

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

// Type exports
export type BusinessEntityManagementConfig = z.infer<typeof BusinessEntityManagementConfigSchema>;
