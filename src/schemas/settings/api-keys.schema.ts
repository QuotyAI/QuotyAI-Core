import { z } from 'zod';
import { MongoDbIdParamSchema } from '../common.schema';

/**
 * API Key schema for responses (without the raw key)
 * Based on the ApiKey model from mongodb.model.ts
 */
export const ApiKeySchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'API Key ID' }),
    name: z.string().meta({ description: 'Name of the API key' }),
    key: z.string().meta({ description: 'Hashed API key' }),
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
    isActive: z.boolean().meta({ description: 'Whether the API key is active' }),
    createdAt: z.date().meta({ description: 'Creation date', format: 'date-time' }),
    lastUsedAt: z.date().optional().meta({ description: 'Last used date', format: 'date-time' }),
    expiresAt: z.date().optional().meta({ description: 'Expiration date', format: 'date-time' }),
    deletedAt: z.date().optional().meta({ description: 'Deletion date', format: 'date-time' }),
}).strip().meta({ ref: 'ApiKey' });

/**
 * Create API Key request schema
 */
export const CreateApiKeySchema = z.object({
    name: z.string().meta({ description: 'Name of the API key' }),
    expiresAt: z.string().optional().meta({ description: 'Expiration date in ISO format' }),
}).meta({ ref: 'CreateApiKey' });

/**
 * Create API Key response schema (includes the raw key)
 */
export const CreateApiKeyResponseSchema = z.object({
    key: z.string().meta({ description: 'The raw API key (only shown once upon creation)' }),
    apiKey: ApiKeySchema,
}).strip().meta({ ref: 'CreateApiKeyResponse' });

/**
 * Update API Key request schema
 */
export const UpdateApiKeySchema = z.object({
    name: z.string().optional().meta({ description: 'Name of the API key' }),
    isActive: z.boolean().optional().meta({ description: 'Whether the API key is active' }),
    expiresAt: z.string().optional().meta({ description: 'Expiration date in ISO format' }),
}).meta({ ref: 'UpdateApiKey' });

// Type exports
export type ApiKey = z.infer<typeof ApiKeySchema>;
export type CreateApiKey = z.infer<typeof CreateApiKeySchema>;
export type CreateApiKeyResponse = z.infer<typeof CreateApiKeyResponseSchema>;
export type UpdateApiKey = z.infer<typeof UpdateApiKeySchema>;

// DTO Aliases for backward compatibility with services
export type ApiKeyDto = ApiKey;
export type CreateApiKeyDto = CreateApiKey;
export type CreateApiKeyResponseDto = CreateApiKeyResponse;
export type UpdateApiKeyDto = UpdateApiKey;
