import { z } from 'zod';
import { MongoDbIdParamSchema } from '../common.schema.js';
import { BusinessCodeBaseEnvironmentNameSchema, BusinessCodeBaseEnvironmentName } from '../enums.schema.js';

export const BusinessCodeBaseSeedRequestSchema = z.object({
  files: z.array(z.object({
    key: z.string(),
    content: z.string(),
    mimeType: z.string().optional(),
  })).min(1),
  message: z.string().optional(),
}).meta({ ref: 'BusinessCodeBaseSeedRequest' });

export const BusinessCodeBaseEnvironmentStatusSchema = z.object({
  environments: z.record(z.string(), z.object({
    currentGenerationId: MongoDbIdParamSchema.optional(),
    lockedByThreadId: z.string().optional(),
    lockAcquiredAt: z.date().optional(),
  })),
}).strip().meta({ ref: 'BusinessCodeBaseEnvironmentStatus' });

export const BusinessCodeBaseSeedResponseSchema = z.object({
  success: z.boolean(),
  generationId: z.string(),
}).meta({ ref: 'BusinessCodeBaseSeedResponse' });

export const BusinessCodeBaseStatusResponseSchema = z.record(z.string(), z.object({
  currentGenerationId: z.string().optional(),
  lockedByThreadId: z.string().optional(),
  lockAcquiredAt: z.date().optional(),
})).meta({ ref: 'BusinessCodeBaseStatusResponse' });

export const BusinessCodeBaseCleanQuerySchema = z.object({
  env: BusinessCodeBaseEnvironmentNameSchema.optional().default(BusinessCodeBaseEnvironmentName.NEXT).meta({ description: 'Environment to clean' }),
}).meta({ ref: 'BusinessCodeBaseCleanQuery' });

export const BusinessCodeBaseCleanResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  removedCount: z.number().int().nonnegative(),
}).meta({ ref: 'BusinessCodeBaseCleanResponse' });

export const BusinessCodeBaseScaffoldResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
}).meta({ ref: 'BusinessCodeBaseScaffoldResponse' });

export type BusinessCodeBaseSeedRequest = z.infer<typeof BusinessCodeBaseSeedRequestSchema>;
export type BusinessCodeBaseEnvironmentStatus = z.infer<typeof BusinessCodeBaseEnvironmentStatusSchema>;
export type BusinessCodeBaseSeedResponse = z.infer<typeof BusinessCodeBaseSeedResponseSchema>;
export type BusinessCodeBaseStatusResponse = z.infer<typeof BusinessCodeBaseStatusResponseSchema>;
export type BusinessCodeBaseCleanQuery = z.infer<typeof BusinessCodeBaseCleanQuerySchema>;
export type BusinessCodeBaseCleanResponse = z.infer<typeof BusinessCodeBaseCleanResponseSchema>;
export type BusinessCodeBaseScaffoldResponse = z.infer<typeof BusinessCodeBaseScaffoldResponseSchema>;
