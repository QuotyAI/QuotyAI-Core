import { z } from 'zod';

export const SendMessageActionSchema = z.object({
  type: z.literal('send_message'),
  message: z.string().meta({ description: 'Message to send to the customer' }),
}).meta({ ref: 'SendMessageAction' });

export const SendLinkedAttachmentsActionSchema = z.object({
  type: z.literal('send_linked_attachments'),
  attachmentIds: z.array(z.string()).min(1).meta({ description: 'Attachment file IDs to send' }),
}).meta({ ref: 'SendLinkedAttachmentsAction' });

export const UpdateStateActionSchema = z.object({
  type: z.literal('update_state'),
  key: z.string().meta({ description: 'State key to update' }),
  value: z.unknown().meta({ description: 'New value for the state key' }),
}).meta({ ref: 'UpdateStateAction' });

export const HandoverActionSchema = z.object({
  type: z.literal('handover'),
  reason: z.string().meta({ description: 'Reason for handover' }),
}).meta({ ref: 'HandoverAction' });

export const ShortCircuitActionSchema = z.object({
  type: z.literal('short_circuit'),
}).meta({ ref: 'ShortCircuitAction' });

export const NoopActionSchema = z.object({
  type: z.literal('noop'),
}).meta({ ref: 'NoopAction' });

export const RouterActionSchema = z.discriminatedUnion('type', [
  SendMessageActionSchema,
  SendLinkedAttachmentsActionSchema,
  UpdateStateActionSchema,
  HandoverActionSchema,
  ShortCircuitActionSchema,
  NoopActionSchema,
]).meta({ ref: 'RouterAction' });

export type RouterAction = z.infer<typeof RouterActionSchema>;

export const NotifyAgentActionSchema = z.object({
  type: z.literal('notify_agent'),
  message: z.string().meta({ description: 'Notification message for the agent' }),
}).meta({ ref: 'NotifyAgentAction' });

export const SetContactAttributeActionSchema = z.object({
  type: z.literal('set_contact_attribute'),
  key: z.string().meta({ description: 'Custom attribute key to set on the contact' }),
  value: z.unknown().meta({ description: 'Value for the custom attribute' }),
}).meta({ ref: 'SetContactAttributeAction' });

export const SetConversationAttributeActionSchema = z.object({
  type: z.literal('set_conversation_attribute'),
  key: z.string().meta({ description: 'Custom attribute key to set on the conversation' }),
  value: z.unknown().meta({ description: 'Value for the custom attribute' }),
}).meta({ ref: 'SetConversationAttributeAction' });

export const CallbackActionSchema = z.discriminatedUnion('type', [
  UpdateStateActionSchema,
  NotifyAgentActionSchema,
  SetContactAttributeActionSchema,
  SetConversationAttributeActionSchema,
  NoopActionSchema,
]).meta({ ref: 'CallbackAction' });

export type CallbackAction = z.infer<typeof CallbackActionSchema>;

/**
 * Runtime context passed to deterministic router functions.
 * Includes order data, message, state, business info, customer contact,
 * conversation metadata, and current time.
 */
export const RouterContextSchema = z.object({
  order: z.record(z.string(), z.unknown()).meta({ description: 'Current order input parameters extracted from conversation' }),
  message: z.string().meta({ description: 'Raw customer message text' }),
  state: z.record(z.string(), z.unknown()).meta({ description: 'Full conversation state snapshot' }),
  business: z.object({
    timezone: z.string().optional().meta({ description: 'Business timezone' }),
    name: z.string().optional().meta({ description: 'Business entity name' }),
    primaryIndustry: z.string().optional().meta({ description: 'Primary industry' }),
    secondaryIndustries: z.array(z.string()).optional().meta({ description: 'Secondary industries' }),
    customAttributes: z.record(z.string(), z.unknown()).optional().meta({ description: 'User-defined business-level attributes' }),
  }).meta({ description: 'Business entity snapshot' }),
  contact: z.object({
    name: z.string().optional().meta({ description: 'Customer name' }),
    email: z.string().optional().meta({ description: 'Customer email' }),
    phone: z.string().optional().meta({ description: 'Customer phone number' }),
    avatarUrl: z.string().optional().meta({ description: 'Customer avatar URL' }),
    customAttributes: z.record(z.string(), z.unknown()).optional().meta({ description: 'Custom attributes set on the contact' }),
    channelIdentifiers: z.array(z.object({
      channel: z.string().meta({ description: 'Channel type (facebook, telegram, etc.)' }),
      identifier: z.string().meta({ description: 'Channel-specific user ID' }),
      username: z.string().optional().meta({ description: 'Display username on the channel' }),
    })).optional().meta({ description: 'Identifiers for this contact across channels' }),
  }).optional().meta({ description: 'Customer contact information from the inbox channel' }),
  conversation: z.object({
    channel: z.string().optional().meta({ description: 'Messaging channel type (facebook, telegram, chatwoot, etc.)' }),
    externalId: z.string().optional().meta({ description: 'External conversation identifier (e.g. Facebook conversation ID, Telegram chat ID)' }),
    lastInboundMessage: z.object({
      text: z.string().optional().meta({ description: 'Text content of the last inbound message' }),
      createdAt: z.date().optional().meta({ description: 'Timestamp of the last inbound message' }),
    }).optional().meta({ description: 'Last message received from the customer before the current one' }),
    lastOutboundMessage: z.object({
      text: z.string().optional().meta({ description: 'Text content of the last outbound message' }),
      createdAt: z.date().optional().meta({ description: 'Timestamp of the last outbound message' }),
    }).optional().meta({ description: 'Last message sent to the customer before the current one' }),
    customAttributes: z.record(z.string(), z.unknown()).optional().meta({ description: 'Custom attributes on the conversation' }),
  }).optional().meta({ description: 'Conversation metadata (channel, external IDs, message history)' }),
  now: z.date().meta({ description: 'Current time (injected for determinism)' }),
}).meta({ ref: 'RouterContext' });

export type RouterContext = z.infer<typeof RouterContextSchema>;

/**
 * Runtime context passed to deterministic callback functions.
 * Contains order data, AI response, customer contact, conversation metadata,
 * current state, and business info.
 */
export const CallbackContextSchema = z.object({
  order: z.record(z.string(), z.unknown()).meta({ description: 'Current order input parameters extracted from conversation' }),
  aiResponse: z.string().meta({ description: 'The AI-generated response that was just sent to the customer' }),
  contact: RouterContextSchema.shape.contact.meta({ description: 'Customer contact information' }),
  conversation: RouterContextSchema.shape.conversation.meta({ description: 'Conversation metadata' }),
  state: z.record(z.string(), z.unknown()).optional().meta({ description: 'Conversation state snapshot for post-AI mutations' }),
  business: RouterContextSchema.shape.business.optional().meta({ description: 'Business entity snapshot' }),
}).meta({ ref: 'CallbackContext' });

export type CallbackContext = z.infer<typeof CallbackContextSchema>;

/**
 * Runtime context passed to conditional prompt shouldInclude functions.
 * Contains order data, customer contact, conversation metadata, state, business info, and current time.
 */
export const ConditionContextSchema = z.object({
  order: z.record(z.string(), z.unknown()).meta({ description: 'Current order input parameters extracted from conversation' }),
  contact: RouterContextSchema.shape.contact.meta({ description: 'Customer contact information' }),
  conversation: RouterContextSchema.shape.conversation.meta({ description: 'Conversation metadata' }),
  state: z.record(z.string(), z.unknown()).optional().meta({ description: 'Conversation state snapshot' }),
  business: RouterContextSchema.shape.business.optional().meta({ description: 'Business entity snapshot' }),
  now: z.date().meta({ description: 'Current time (injected for determinism)' }),
}).meta({ ref: 'ConditionContext' });

export type ConditionContext = z.infer<typeof ConditionContextSchema>;

/**
 * Configurable route action for deterministic router instructions.
 * Users configure these visually — each action defines what the router does
 * when its condition is met. Different from RouterAction which is the runtime type
 * (e.g. send_linked_attachments stores multiple attachmentIds in config but a single
 * send_linked_attachments action triggers all linked attachments at runtime).
 */
export const RouteActionConfigSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('send_message'),
    message: z.string().min(1).meta({ description: 'Static message to send to the customer' }),
  }).meta({ ref: 'RouteActionConfigSendMessage' }),
  z.object({
    type: z.literal('send_linked_attachments'),
    attachmentIds: z.array(z.string()).min(1).meta({ description: 'Attachment IDs to send' }),
  }).meta({ ref: 'RouteActionConfigSendAttachments' }),
  z.object({
    type: z.literal('update_state'),
    key: z.string().min(1).meta({ description: 'Conversation state key to update' }),
    value: z.unknown().meta({ description: 'New value for the state key' }),
  }).meta({ ref: 'RouteActionConfigUpdateState' }),
  z.object({
    type: z.literal('handover'),
    reason: z.string().min(1).meta({ description: 'Reason for escalating to a human agent' }),
  }).meta({ ref: 'RouteActionConfigHandover' }),
  z.object({
    type: z.literal('short_circuit'),
  }).meta({ ref: 'RouteActionConfigShortCircuit' }),
]).meta({ ref: 'RouteActionConfig' });

export type RouteActionConfig = z.infer<typeof RouteActionConfigSchema>;