import { z } from 'zod';
import { UserRoleSchema, UserTenantRoleSchema } from './enums.schema.js';

/**
 * Create user request schema
 */
export const CreateUserRequestSchema = z.object({
    firebaseId: z.string().meta({
        description: 'Firebase user ID',
        example: 'firebase-uid-123',
    }),
    email: z.string().email().meta({
        description: 'User email',
        example: 'user@example.com',
    }),
    role: UserRoleSchema.optional().meta({
        description: 'User role',
        example: 'admin',
    }),
}).meta({ ref: 'CreateUserRequest' });

/**
 * User response schema
 */
export const UserResponseSchema = z.object({
    _id: z.string().meta({
        description: 'User ID',
        example: '507f1f77bcf86cd799439011',
    }),
    externalId: z.string().meta({
        description: 'External ID (Firebase UID)',
        example: 'firebase-uid-123',
    }),
    email: z.string().email().meta({
        description: 'User email',
        example: 'user@example.com',
    }),
    role: UserRoleSchema.meta({
        description: 'User role',
        example: 'admin',
    }),
    isActive: z.boolean().meta({
        description: 'Whether user is active',
        example: true,
    }),
    createdAt: z.date().meta({
        description: 'User creation timestamp',
        example: '2024-01-01T00:00:00.000Z',
    }),
    updatedAt: z.date().optional().meta({
        description: 'User last update timestamp',
    }),
}).meta({ ref: 'UserResponse' });

/**
 * User tenant summary association schema
 */
export const UserTenantSummarySchema = z.object({
    _id: z.string().meta({
        description: 'Tenant ID',
        example: '507f1f77bcf86cd799439011',
    }),
    name: z.string().meta({
        description: 'Tenant name',
        example: 'My Company',
    }),
    role: UserTenantRoleSchema.meta({
        description: 'User role in this tenant',
        example: 'owner',
    }),
}).meta({ ref: 'UserTenant' });

/**
 * User with tenants response schema
 */
export const UserWithTenantsSchema = UserResponseSchema.extend({
    tenants: z.array(UserTenantSummarySchema).meta({
        description: 'Associated tenants',
    }),
}).meta({ ref: 'UserWithTenants' });

/**
 * Token response schema
 */
export const TokenResponseSchema = z.object({
    accessToken: z.string().meta({
        description: 'JWT access token',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    }),
    expiresIn: z.number().meta({
        description: 'Token expiration time in seconds',
        example: 3600,
    }),
    tokenType: z.string().meta({
        description: 'Token type',
        example: 'Bearer',
    }),
}).meta({ ref: 'TokenResponse' });

// Type exports
export type CreateUserRequest = z.infer<typeof CreateUserRequestSchema>;
export type UserResponse = z.infer<typeof UserResponseSchema>;
export type UserTenantSummary = z.infer<typeof UserTenantSummarySchema>;
export type UserWithTenants = z.infer<typeof UserWithTenantsSchema>;
export type TokenResponse = z.infer<typeof TokenResponseSchema>;
