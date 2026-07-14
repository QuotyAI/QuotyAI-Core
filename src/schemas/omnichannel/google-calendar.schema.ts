import { z } from 'zod';

export const GoogleAuthUrlResponseSchema = z
  .object({
    url: z.string(),
  })
  .meta({ ref: 'GoogleAuthUrlResponse' });

export const GoogleCalendarSettingsSchema = z
  .object({
    connected: z.boolean(),
    selectedCalendarIds: z.array(z.string()).optional(),
    aiInstructions: z.string().optional(),
  })
  .meta({ ref: 'GoogleCalendarSettings' });

export const GoogleCalendarListItemSchema = z
  .object({
    id: z.string(),
    summary: z.string(),
    description: z.string().optional(),
  })
  .meta({ ref: 'GoogleCalendarListItem' });

export const SelectCalendarRequestSchema = z
  .object({
    calendarId: z.string(),
  })
  .meta({ ref: 'SelectCalendarRequest' });

export const UpdateGoogleCalendarSettingsRequestSchema = z
  .object({
    selectedCalendarIds: z.array(z.string()).optional(),
    aiInstructions: z.string().optional(),
  })
  .meta({ ref: 'UpdateGoogleCalendarSettingsRequest' });

export const GoogleCalendarActionSuccessSchema = z
  .object({
    success: z.boolean(),
  })
  .meta({ ref: 'GoogleCalendarActionSuccess' });

export const GoogleCalendarIntegrationSchema = z
  .object({
    id: z.string(),
    businessEntityId: z.string(),
    settings: GoogleCalendarSettingsSchema,
    createdAt: z.string().datetime(),
  })
  .meta({ ref: 'GoogleCalendarIntegration' });

export const GoogleCalendarIntegrationsResponseSchema = z
  .object({
    integrations: z.array(GoogleCalendarIntegrationSchema),
  })
  .meta({ ref: 'GoogleCalendarIntegrationsResponse' });

/**
 * Business entity ID query parameter
 */
export const BusinessEntityIdQuerySchema = z.object({
  businessEntityId: z.string().meta({ description: 'Business entity ID' }),
}).meta({ ref: 'BusinessEntityIdQuery' });

/**
 * Integration ID query parameter
 */
export const IntegrationIdQuerySchema = z.object({
  integrationId: z.string().meta({ description: 'Integration ID' }),
}).meta({ ref: 'IntegrationIdQuery' });
