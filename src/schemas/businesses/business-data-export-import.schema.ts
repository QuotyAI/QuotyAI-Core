import { z } from 'zod';
import { FactFormatEnumSchema, FactTagEnumSchema, ImportDataTypeSchema, ResponseFormatSchema } from '../enums.schema.js';
import { MongoDbIdParamSchema } from '../common.schema.js';

/**
 * Parsed Fact schema for import results
 */
const ParsedFactSchema = z.object({
    content: z.string(),
    tags: z.array(FactTagEnumSchema),
    format: FactFormatEnumSchema,
    confidence: z.number(),
    requiresReview: z.boolean().optional(),
}).meta({ ref: 'ParsedFact' });

/**
 * Parsed Instruction schema for import results
 */
const ParsedInstructionSchema = z.object({
    content: z.string(),
    category: z.string(),
    stages: z.array(z.string()),
    confidence: z.number(),
    requiresReview: z.boolean().optional(),
}).meta({ ref: 'ParsedInstruction' });

/**
 * Parsed Config schema for import results
 */
const ParsedConfigSchema = z.object({
    displayAssistantName: z.string().optional(),
    tone: z.string().optional(),
    pitchIntensity: z.string().optional(),
    handoverSensitivity: z.string().optional(),
    canQuote: z.boolean().optional(),
    makeReservations: z.boolean().optional(),
    provideIntroduction: z.boolean().optional(),
    preferredLanguageCode: z.string().optional(),
    confidence: z.number(),
    requiresReview: z.boolean().optional(),
}).meta({ ref: 'ParsedConfig' });

/**
 * Adapted Config schema for migration results - compatible with MappedConfig from agent
 */
const AdaptedConfigSchema = z.object({
    tone: z.string().optional(),
    pitchIntensity: z.string().optional(),
    handoverSensitivity: z.string().optional(),
    canQuote: z.boolean().optional(),
    makeReservations: z.boolean().optional(),
    preferredLanguageCode: z.string().optional(),
    confidence: z.number(),
    adaptationReasoning: z.string(),
    requiresReview: z.boolean(),
}).meta({ ref: 'AdaptedConfig' });

/**
 * Import Result schema (for import analysis results)
 */
export const ImportResultSchema = z.object({
    facts: z.array(ParsedFactSchema),
    instructions: z.array(ParsedInstructionSchema),
    config: ParsedConfigSchema.optional(),
    sourceSummary: z.string(),
    recommendedImportType: ImportDataTypeSchema,
    warnings: z.array(z.string()),
}).meta({ ref: 'ImportResult' });

/**
 * Adapted Fact schema for migration results
 */
const AdaptedFactSchema = z.object({
    adaptedContent: z.string(),
    originalContent: z.string(),
    tags: z.array(FactTagEnumSchema),
    confidence: z.number(),
    requiresReview: z.boolean(),
    adaptationReasoning: z.string(),
}).meta({ ref: 'AdaptedFact' });

/**
 * Adapted Instruction schema for migration results
 */
const AdaptedInstructionSchema = z.object({
    adaptedContent: z.string(),
    originalContent: z.string(),
    category: z.string(),
    stages: z.array(z.string()),
    confidence: z.number(),
    requiresReview: z.boolean(),
    adaptationReasoning: z.string(),
}).meta({ ref: 'AdaptedInstruction' });

/**
 * Migration Result schema (for migration analysis results)
 */
export const MigrationResultSchema = z.object({
    facts: z.array(AdaptedFactSchema),
    instructions: z.array(AdaptedInstructionSchema),
    config: AdaptedConfigSchema.optional(),
    summary: z.string(),
    warnings: z.array(z.string()),
    recommendations: z.array(z.string()),
}).meta({ ref: 'MigrationResult' });

/**
 * Export Business Data request schema
 */
export const ExportBusinessDataSchema = z.object({
    includeFacts: z.boolean().optional(),
    includeInstructions: z.boolean().optional(),
    includeReceipts: z.boolean().optional(),
    includeDialogs: z.boolean().optional(),
    targetLanguage: z.string().optional(),
    format: ResponseFormatSchema,
}).meta({ ref: 'ExportBusinessData' });

/**
 * Import Business Data request schema
 */
export const ImportBusinessDataSchema = z.object({
    sourceText: z.string(),
    importType: ImportDataTypeSchema.optional(),
    targetLanguage: z.string().optional(),
    autoApproveHighConfidence: z.boolean().optional(),
}).meta({ ref: 'ImportBusinessData' });

/**
 * Apply Import request schema - flat structure for service compatibility
 */
export const ApplyImportSchema = z.object({
    importResult: ImportResultSchema,
    applyFacts: z.boolean().optional(),
    applyInstructions: z.boolean().optional(),
    applyConfig: z.boolean().optional(),
    minConfidence: z.number().optional(),
}).meta({ ref: 'ApplyImport' });

/**
 * Migrate Business Data request schema
 */
export const MigrateBusinessDataSchema = z.object({
    sourceBusinessEntityId: MongoDbIdParamSchema,
    includeFacts: z.boolean().optional(),
    includeInstructions: z.boolean().optional(),
    includeConfig: z.boolean().optional(),
}).meta({ ref: 'MigrateBusinessData' });

/**
 * Apply Migration request schema - flat structure for service compatibility
 */
export const ApplyMigrationSchema = z.object({
    migrationResult: MigrationResultSchema,
    applyFacts: z.boolean().optional(),
    applyInstructions: z.boolean().optional(),
    applyConfig: z.boolean().optional(),
}).meta({ ref: 'ApplyMigration' });

/**
 * Apply Result response schema
 */
export const ApplyResultSchema = z.object({
    factsApplied: z.number(),
    instructionsApplied: z.number(),
    configApplied: z.boolean(),
}).meta({ ref: 'ApplyResult' });

// Type exports
export type ExportBusinessData = z.infer<typeof ExportBusinessDataSchema>;
export type ImportBusinessData = z.infer<typeof ImportBusinessDataSchema>;
export type ApplyImport = z.infer<typeof ApplyImportSchema>;
export type MigrateBusinessData = z.infer<typeof MigrateBusinessDataSchema>;
export type ApplyMigration = z.infer<typeof ApplyMigrationSchema>;
export type ApplyResult = z.infer<typeof ApplyResultSchema>;
export type ImportResult = z.infer<typeof ImportResultSchema>;
export type MigrationResult = z.infer<typeof MigrationResultSchema>;

// DTO Aliases for backward compatibility with services
export type ExportBusinessDataDto = ExportBusinessData;
export type ImportBusinessDataDto = ImportBusinessData;
export type ApplyImportDto = ApplyImport;
export type MigrateBusinessDataDto = MigrateBusinessData;
export type ApplyMigrationDto = ApplyMigration;
export type ApplyResultDto = ApplyResult;
export type ImportResultDto = ImportResult;
export type MigrationResultDto = MigrationResult;
export type ExportBusinessDataResult = ImportResult;
export type ExportBusinessDataResultDto = ImportResult;
export type ApplyImportResult = ApplyResult;
export type ApplyImportResultDto = ApplyResult;
export type ApplyMigrationResult = ApplyResult;
export type ApplyMigrationResultDto = ApplyResult;
export type ImportDataType = z.infer<typeof ImportDataTypeSchema>;
export type ImportDataTypeDto = ImportDataType;
export type ParsedFact = z.infer<typeof ParsedFactSchema>;
export type ParsedFactDto = ParsedFact;
export type ParsedInstruction = z.infer<typeof ParsedInstructionSchema>;
export type ParsedInstructionDto = ParsedInstruction;
export type ParsedConfig = z.infer<typeof ParsedConfigSchema>;
export type ParsedConfigDto = ParsedConfig;
