import { z } from 'zod';
import { MongoDbIdParamSchema } from '../common.schema';

/**
 * User schema
 */
export const UserSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'User ID', format: 'uuid' }),
    firebaseId: z.string().meta({ description: 'Firebase user ID' }),
    email: z.string().meta({ description: 'User email' }),
    role: z.string().optional().meta({ description: 'User role' }),
    selectedTenantId: MongoDbIdParamSchema.optional().meta({ description: 'Selected tenant ID', format: 'uuid' }),
    isActive: z.boolean().meta({ description: 'Whether user is active' }),
    createdAt: z.date().meta({ description: 'Creation date', format: 'date-time' }),
    updatedAt: z.date().optional().meta({ description: 'Update date', format: 'date-time' }),
    deletedAt: z.date().optional().meta({ description: 'Deletion date', format: 'date-time' }),
}).meta({ ref: 'User' });

/**
 * Create User request schema
 */
export const CreateUserSchema = z.object({
    firebaseId: z.string().meta({ description: 'Firebase user ID' }),
    email: z.string().meta({ description: 'User email' }),
    role: z.string().optional().meta({ description: 'User role' }),
}).meta({ ref: 'CreateUser' });

// Type exports
export type User = z.infer<typeof UserSchema>;
export type CreateUser = z.infer<typeof CreateUserSchema>;
