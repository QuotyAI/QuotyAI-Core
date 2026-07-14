import { z } from 'zod';
import { ExtractedEntitySchema } from './ocr.schema.js';
import { MongoDbIdParamSchema } from '../common.schema.js';

/**
 * Business Entity Attachment File schema
 */
export const BusinessEntityAttachmentFileSchema = z.object({
    _id: MongoDbIdParamSchema.meta({ description: 'Attachment ID' }),
    tenantId: MongoDbIdParamSchema.meta({ description: 'Tenant ID' }),
    businessEntityId: MongoDbIdParamSchema.meta({ description: 'Business Entity ID' }),
    filename: z.string().meta({ description: 'Stored filename' }),
    originalName: z.string().meta({ description: 'Original filename' }),
    mimeType: z.string().meta({ description: 'MIME type' }),
    fileUrl: z.string().meta({ description: 'GCP Storage URL for the file' }),
    previewUrl: z.string().optional().meta({ description: 'GCP Storage URL for the preview/thumbnail' }),
    uploadedBy: z.string().optional().meta({ description: 'Uploaded by user ID' }),
    uploadedAt: z.date().optional().meta({ description: 'Upload date' }),
    lastUsedAt: z.date().optional().meta({ description: 'Last used date' }),
    deletedAt: z.date().optional().meta({ description: 'Deletion date' }),
    generatedName: z.string().optional().meta({ description: 'AI generated name' }),
    generatedDescription: z.string().optional().meta({ description: 'AI generated description' }),
    extractedFullText: z.string().optional().meta({ description: 'OCR extracted full text' }),
    extractedEntities: z.array(ExtractedEntitySchema).optional().meta({ description: 'OCR extracted entities' }),
    extractedConfidence: z.number().optional().meta({ description: 'OCR extraction confidence score' }),
}).meta({ ref: 'BusinessEntityAttachmentFile' });

// Type exports
export type BusinessEntityAttachmentFile = z.infer<typeof BusinessEntityAttachmentFileSchema>;
export type BusinessEntityAttachmentFileDto = BusinessEntityAttachmentFile;
