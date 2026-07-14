import { z } from 'zod';
import { CountrySchema, TenantRoleSchema } from '../enums.schema.js';
import { MongoDbIdParamSchema } from '../common.schema.js';

/**
 * Tenant schema
 */
export const TenantSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
    name: z.string().meta({ description: 'Tenant name' }),
    description: z.string().optional().meta({ description: 'Tenant description' }),
    countryCode: CountrySchema.optional().meta({ description: 'Country code' }),
    preferredTimezone: z.string().optional().meta({ description: 'IANA timezone string' }),
    teamLanguageCode: z.string().optional().meta({ description: 'Team language code' }),
    encryptedDek: z.string().optional().meta({ description: 'Encrypted Data Encryption Key (wrapped with KEK)' }),
    createdBy: MongoDbIdParamSchema.meta({ description: 'User ID who created the tenant' }),
    createdAt: z.date().optional().meta({ description: 'Creation date' }),
    updatedAt: z.date().optional().meta({ description: 'Update date' }),
    deletedAt: z.date().optional().meta({ description: 'Deletion date' }),
}).strip().meta({ ref: 'Tenant' });

/**
 * User Tenant relationship schema
 */
export const UserTenantSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'User Tenant ID' }),
    userId: z.string().meta({ description: 'User ID' }),
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
    role: TenantRoleSchema.meta({ description: 'Role within the tenant' }),
    assignedAt: z.date().optional().meta({ description: 'Assignment date' }),
    deletedAt: z.date().optional().meta({ description: 'Deletion date' }),
}).strip().meta({ ref: 'UserTenant' });

/**
 * Tenant User schema (user info for tenant-scoped responses)
 */
export const TenantUserSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'User ID' }),
    firebaseId: z.string().meta({ description: 'Firebase user ID' }),
    email: z.string().meta({ description: 'User email' }),
    role: z.string().optional().meta({ description: 'User role' }),
    selectedTenantId: MongoDbIdParamSchema.optional().meta({ description: 'Selected tenant ID' }),
    isActive: z.boolean().optional().meta({ description: 'Whether user is active' }),
    createdAt: z.date().optional().meta({ description: 'Creation date' }),
    updatedAt: z.date().optional().meta({ description: 'Update date' }),
    deletedAt: z.date().optional().meta({ description: 'Deletion date' }),
}).strip().meta({ ref: 'User' });

/**
 * Create Tenant request schema
 */
export const CreateTenantSchema = z.object({
    name: z.string().meta({ description: 'Tenant name' }),
    description: z.string().optional().meta({ description: 'Tenant description' }),
    countryCode: CountrySchema.optional().meta({ description: 'Country code' }),
}).meta({ ref: 'CreateTenant' });

/**
 * Update Tenant Name request schema
 */
export const UpdateTenantNameSchema = z.object({
    name: z.string().meta({ description: 'New tenant name' }),
}).meta({ ref: 'UpdateTenantName' });

/**
 * Update Tenant Description request schema
 */
export const UpdateTenantDescriptionSchema = z.object({
    description: z.string().meta({ description: 'New tenant description' }),
}).meta({ ref: 'UpdateTenantDescription' });

/**
 * Update Tenant Country Code request schema
 */
export const UpdateTenantCountryCodeSchema = z.object({
    countryCode: CountrySchema.meta({ description: 'New country code' }),
}).meta({ ref: 'UpdateTenantCountryCode' });

/**
 * Update Tenant Team Language Code request schema
 */
export const UpdateTenantTeamLanguageCodeSchema = z.object({
    teamLanguageCode: z.string().meta({ description: 'New team language code' }),
}).meta({ ref: 'UpdateTenantTeamLanguageCode' });

/**
 * Update Selected Tenant request schema
 */
export const UpdateSelectedTenantSchema = z.object({
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID to select' }),
}).meta({ ref: 'UpdateSelectedTenant' });

/**
 * Assign User to Tenant request schema
 */
export const AssignUserToTenantSchema = z.object({
    role: TenantRoleSchema.optional().meta({ description: 'Role to assign' }),
}).meta({ ref: 'AssignUserToTenant' });

// Type exports
export type Tenant = z.infer<typeof TenantSchema>;
export type UserTenant = z.infer<typeof UserTenantSchema>;
export type TenantUser = z.infer<typeof TenantUserSchema>;
export type CreateTenant = z.infer<typeof CreateTenantSchema>;
export type UpdateTenantName = z.infer<typeof UpdateTenantNameSchema>;
export type UpdateTenantDescription = z.infer<typeof UpdateTenantDescriptionSchema>;
export type UpdateTenantCountryCode = z.infer<typeof UpdateTenantCountryCodeSchema>;
export type UpdateTenantTeamLanguageCode = z.infer<typeof UpdateTenantTeamLanguageCodeSchema>;
export type UpdateSelectedTenant = z.infer<typeof UpdateSelectedTenantSchema>;
export type AssignUserToTenant = z.infer<typeof AssignUserToTenantSchema>;
