import { z } from 'zod';
import { MongoDbIdParamSchema } from '../common.schema.js';
import {
  BusinessCodeBaseGenerationStateSchema,
  BusinessCodeBaseEnvironmentEventActionSchema,
  BusinessCodeBaseFileChangeActionSchema,
} from '../enums.schema.js';

export const BusinessCodeBaseGenerationDeltaSchema = z.object({
  added: z.array(z.string()),
  modified: z.array(z.string()),
  removed: z.array(z.string()),
}).strip().meta({ ref: 'BusinessCodeBaseGenerationDelta' });

export const BusinessCodeBaseValidationResultsSchema = z.object({
  passed: z.boolean(),
  errors: z.array(z.string()),
}).strip().meta({ ref: 'BusinessCodeBaseValidationResults' });

export const FileVersionEntrySchema = z.object({
  key: z.string(),
  versionId: MongoDbIdParamSchema,
}).strip().meta({ ref: 'FileVersionEntry' });

export const BusinessCodeBaseGenerationSchema = z.object({
  _id: MongoDbIdParamSchema,
  tenantId: MongoDbIdParamSchema,
  businessEntityId: MongoDbIdParamSchema,
  environment: z.string(),
  files: z.array(FileVersionEntrySchema),
  parentGenerationId: MongoDbIdParamSchema.optional(),
  diffSummary: BusinessCodeBaseGenerationDeltaSchema,
  validationResults: BusinessCodeBaseValidationResultsSchema,
  state: BusinessCodeBaseGenerationStateSchema,
  message: z.string(),
  author: z.string(),
  domainsTouched: z.array(z.string()).optional(),
  sealedAt: z.date().optional(),
  createdAt: z.date(),
  approvedAt: z.date().optional(),
  promotedAt: z.date().optional(),
  rolledBackAt: z.date().optional(),
  rejectedAt: z.date().optional(),
}).strip().meta({ ref: 'BusinessCodeBaseGeneration' });

export const BusinessCodeBasePromoteRequestSchema = z.object({
  reason: z.string().optional(),
}).meta({ ref: 'BusinessCodeBasePromoteRequest' });

export const BusinessCodeBaseRollbackRequestSchema = z.object({
  targetGenerationId: MongoDbIdParamSchema,
  reason: z.string().optional(),
}).meta({ ref: 'BusinessCodeBaseRollbackRequest' });

export const BusinessCodeBaseEnvironmentComparisonFileSchema = z.object({
  key: z.string(),
  action: BusinessCodeBaseFileChangeActionSchema,
  contentDiff: z.object({
    added: z.array(z.string()),
    removed: z.array(z.string()),
  }).optional().meta({ description: 'Line-level diff for modified files. Present only when content diff is requested.' }),
}).strip().meta({ ref: 'BusinessCodeBaseEnvironmentComparisonFile' });

export const BusinessCodeBaseEnvironmentComparisonResponseSchema = z.object({
  summary: BusinessCodeBaseGenerationDeltaSchema,
  files: z.array(BusinessCodeBaseEnvironmentComparisonFileSchema),
}).strip().meta({ ref: 'BusinessCodeBaseEnvironmentComparisonResponse' });

export const BusinessCodeBaseEnvironmentEventSchema = z.object({
  _id: MongoDbIdParamSchema,
  environment: z.string(),
  action: BusinessCodeBaseEnvironmentEventActionSchema,
  fromGenerationId: MongoDbIdParamSchema,
  toGenerationId: MongoDbIdParamSchema,
  reason: z.string().optional(),
  performedBy: z.string(),
  performedAt: z.date(),
}).strip().meta({ ref: 'BusinessCodeBaseEnvironmentEvent' });

export const BusinessCodeBaseHistoryEntrySchema = z.object({
  generationId: MongoDbIdParamSchema,
  message: z.string(),
  state: BusinessCodeBaseGenerationStateSchema,
  author: z.string(),
  createdAt: z.date(),
  diffSummary: BusinessCodeBaseGenerationDeltaSchema,
}).strip().meta({ ref: 'BusinessCodeBaseHistoryEntry' });

export const BusinessCodeBaseActionResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
}).meta({ ref: 'BusinessCodeBaseActionResponse' });

export const BusinessCodeBaseListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
}).partial().meta({ ref: 'BusinessCodeBaseListQuery' });

export type FileVersionEntry = z.infer<typeof FileVersionEntrySchema>;
export type BusinessCodeBaseGeneration = z.infer<typeof BusinessCodeBaseGenerationSchema>;
export type BusinessCodeBasePromoteRequest = z.infer<typeof BusinessCodeBasePromoteRequestSchema>;
export type BusinessCodeBaseRollbackRequest = z.infer<typeof BusinessCodeBaseRollbackRequestSchema>;
export type BusinessCodeBaseEnvironmentComparisonFile = z.infer<typeof BusinessCodeBaseEnvironmentComparisonFileSchema>;
export type BusinessCodeBaseEnvironmentComparisonResponse = z.infer<typeof BusinessCodeBaseEnvironmentComparisonResponseSchema>;
export type BusinessCodeBaseEnvironmentEvent = z.infer<typeof BusinessCodeBaseEnvironmentEventSchema>;
export type BusinessCodeBaseHistoryEntry = z.infer<typeof BusinessCodeBaseHistoryEntrySchema>;
export type BusinessCodeBaseActionResponse = z.infer<typeof BusinessCodeBaseActionResponseSchema>;
export type BusinessCodeBaseListQuery = z.infer<typeof BusinessCodeBaseListQuerySchema>;
