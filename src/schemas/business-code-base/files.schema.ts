import { z } from 'zod';
import { MongoDbIdParamSchema } from '../common.schema.js';
import { BusinessCodeBaseEnvironmentNameSchema, BusinessCodeBaseEnvironmentName, BusinessCodeBaseGenerationStateSchema } from '../enums.schema.js';

export const BusinessCodeBaseFileSchema = z.object({
  _id: MongoDbIdParamSchema,
  key: z.string().meta({ description: 'Path, e.g. /sales-assistant/skills/offerings/schema/schema.json' }),
  size: z.number().int().nonnegative(),
  mimeType: z.string(),
  content: z.string(),
  createdAt: z.date(),
}).strip().meta({ ref: 'BusinessCodeBaseFile' });

export const BusinessCodeBasePutFileRequestSchema = z.object({
  key: z.string().min(1).meta({ description: 'File path, e.g. /sales-assistant/skills/offerings/schema/schema.json' }),
  content: z.string(),
  mimeType: z.string().optional(),
}).meta({ ref: 'BusinessCodeBasePutFileRequest' });

export const BusinessCodeBaseListFilesQuerySchema = z.object({
  prefix: z.string().optional().default('/').meta({ description: 'Key prefix to filter by' }),
  env: BusinessCodeBaseEnvironmentNameSchema.optional().default(BusinessCodeBaseEnvironmentName.LIVE).meta({ description: 'Environment bucket to read from' }),
}).meta({ ref: 'BusinessCodeBaseListFilesQuery' });

export const BusinessCodeBaseGetFileQuerySchema = z.object({
  key: z.string().min(1).meta({ description: 'File path, e.g. /sales-assistant/skills/offerings/schema/schema.json' }),
  env: BusinessCodeBaseEnvironmentNameSchema.optional().default(BusinessCodeBaseEnvironmentName.LIVE).meta({ description: 'Environment bucket to read from' }),
}).meta({ ref: 'BusinessCodeBaseGetFileQuery' });

export const BusinessCodeBaseDeleteFileQuerySchema = z.object({
  key: z.string().min(1).meta({ description: 'File path to delete' }),
}).meta({ ref: 'BusinessCodeBaseDeleteFileQuery' });

export type BusinessCodeBaseFile = z.infer<typeof BusinessCodeBaseFileSchema>;
export type BusinessCodeBasePutFileRequest = z.infer<typeof BusinessCodeBasePutFileRequestSchema>;
export type BusinessCodeBaseListFilesQuery = z.infer<typeof BusinessCodeBaseListFilesQuerySchema>;
export type BusinessCodeBaseGetFileQuery = z.infer<typeof BusinessCodeBaseGetFileQuerySchema>;
export type BusinessCodeBaseDeleteFileQuery = z.infer<typeof BusinessCodeBaseDeleteFileQuerySchema>;

// ── File version diff ──────────────────────────────────────────────────────

export const BusinessCodeBaseFileVersionDiffHunkSchema = z.object({
  baseLine: z.number().int().nonnegative().describe('Line number in version A where this hunk starts'),
  added: z.array(z.string()).describe('Lines added in version B'),
  removed: z.array(z.string()).describe('Lines removed from version A'),
}).strip().meta({ ref: 'BusinessCodeBaseFileVersionDiffHunk' });

export const BusinessCodeBaseFileVersionDiffResponseSchema = z.object({
  versionAId: MongoDbIdParamSchema,
  versionBId: MongoDbIdParamSchema,
  hunks: z.array(BusinessCodeBaseFileVersionDiffHunkSchema),
  stats: z.object({
    addedLines: z.number().int().nonnegative(),
    removedLines: z.number().int().nonnegative(),
  }).strip(),
}).strip().meta({ ref: 'BusinessCodeBaseFileVersionDiffResponse' });

export const BusinessCodeBaseFileVersionDiffQuerySchema = z.object({
  key: z.string().min(1).meta({ description: 'File path to diff' }),
  versionA: MongoDbIdParamSchema.describe('ObjectId of the base version'),
  versionB: MongoDbIdParamSchema.describe('ObjectId of the target version'),
}).meta({ ref: 'BusinessCodeBaseFileVersionDiffQuery' });

export type BusinessCodeBaseFileVersionDiffHunk = z.infer<typeof BusinessCodeBaseFileVersionDiffHunkSchema>;
export type BusinessCodeBaseFileVersionDiffResponse = z.infer<typeof BusinessCodeBaseFileVersionDiffResponseSchema>;
export type BusinessCodeBaseFileVersionDiffQuery = z.infer<typeof BusinessCodeBaseFileVersionDiffQuerySchema>;

// ── File version list & content ───────────────────────────────────────────

export const BusinessCodeBaseFileVersionListEntrySchema = z.object({
  generationId: MongoDbIdParamSchema,
  versionId: MongoDbIdParamSchema,
  createdAt: z.coerce.date(),
  message: z.string(),
  author: z.string(),
  state: BusinessCodeBaseGenerationStateSchema,
}).strip().meta({ ref: 'BusinessCodeBaseFileVersionListEntry' });

export const BusinessCodeBaseFileVersionContentSchema = z.object({
  content: z.string(),
  mimeType: z.string(),
  size: z.number().int().nonnegative(),
}).strip().meta({ ref: 'BusinessCodeBaseFileVersionContent' });

export const BusinessCodeBaseListFileVersionsQuerySchema = z.object({
  key: z.string().min(1).meta({ description: 'File path to list versions for' }),
  env: BusinessCodeBaseEnvironmentNameSchema.optional().default(BusinessCodeBaseEnvironmentName.LIVE).meta({ description: 'Environment to list versions from' }),
}).meta({ ref: 'BusinessCodeBaseListFileVersionsQuery' });

export type BusinessCodeBaseFileVersionListEntry = z.infer<typeof BusinessCodeBaseFileVersionListEntrySchema>;
export type BusinessCodeBaseFileVersionContent = z.infer<typeof BusinessCodeBaseFileVersionContentSchema>;
export type BusinessCodeBaseListFileVersionsQuery = z.infer<typeof BusinessCodeBaseListFileVersionsQuerySchema>;
