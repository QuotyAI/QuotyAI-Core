import { z } from 'zod';
import { ImageOcrMetadata } from '../common.schema.js';
import { ALLOWED_ATTACHMENT_MIME_TYPES, MAX_FILE_SIZE_BYTES } from '../file-validation.js';
/**
 * Extracted Entity schema - represents an entity extracted from OCR
 */
export const ExtractedEntitySchema = z.object({
    type: z.string(),
    value: z.string(),
    confidence: z.number().optional(),
}).meta({ ref: 'ExtractedEntity' });

export type ExtractedEntity = z.infer<typeof ExtractedEntitySchema>;
export type ExtractedEntityDto = ExtractedEntity;

/**
 * OCR Image Request schema
 */
export const OcrImageRequestSchema = z.object({
    imageDataBase64: z.string().optional(),
    imageUrl: z.string().optional(),
    imageMimeType: z.string().optional(),
    additionalContext: z.string().optional(),
}).meta({ ref: 'OcrImageRequest' });

/**
 * Extracted Attachment Image schema - for OCR extraction results
 */
export const ExtractedAttachmentImageSchema = z.object({
    name: z.string().optional(),
    description: z.string().optional(),
    fullText: z.string().optional(),
    entities: z.array(ExtractedEntitySchema).optional(),
    confidence: z.number().optional(),
}).meta({ ref: 'ExtractedAttachmentImage' });

// Type exports
export type OcrImageRequest = z.infer<typeof OcrImageRequestSchema>;
export type ExtractedAttachmentImage = z.infer<typeof ExtractedAttachmentImageSchema>;

// DTO Aliases for backward compatibility
export type OcrMetadataDto = ImageOcrMetadata;
export type OcrImageRequestDto = OcrImageRequest;
export type ExtractedAttachmentImageDto = ExtractedAttachmentImage;

/**
 * Attachment Image part schema (for multiple images)
 */
export const ImagePartSchema = z.object({
    imageData: z.string().meta({ description: 'Base64 encoded image data' }),
    imageMimeType: z.string().meta({ description: 'MIME type of the image', example: 'image/jpeg' }),
}).meta({ ref: 'ImagePart' });

export type ImagePart = z.infer<typeof ImagePartSchema>;
export type ImagePartDto = ImagePart;

/**
 * Attachment Image Extraction Request schema
 * Used to request OCR extraction from attachment images
 */
export const AttachmentImageExtractionRequestSchema = z.object({
    imageData: z.string().optional(),
    imageMimeType: z.string().optional(),
    images: z.array(ImagePartSchema).optional(),
    additionalContext: z.string().optional(),
}).meta({ ref: 'AttachmentImageExtractionRequest' });

export type AttachmentImageExtractionRequest = z.infer<typeof AttachmentImageExtractionRequestSchema>;
export type AttachmentImageExtractionRequestDto = AttachmentImageExtractionRequest;

/**
 * Create Business Entity Attachment DTO schema
 */
export const CreateBusinessEntityAttachmentSchema = z.object({
    businessEntityId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format'),
    filename: z.string().max(255).refine(
        (f) => !/[\\/:*?"<>|\x00-\x1f]/.test(f),
        'Filename contains invalid characters'
    ),
    originalName: z.string().max(255),
    mimeType: z.enum(ALLOWED_ATTACHMENT_MIME_TYPES as unknown as [string, ...string[]], {
        message: `MIME type not allowed. Allowed: ${ALLOWED_ATTACHMENT_MIME_TYPES.join(', ')}`,
    }),
    uploadedBy: z.string().optional(),
    fileData: z.string().refine(
        (data) => {
            const decoded = Buffer.from(data, 'base64');
            return decoded.length <= MAX_FILE_SIZE_BYTES;
        },
        `File size exceeds ${MAX_FILE_SIZE_BYTES / (1024 * 1024)}MB limit`
    ).describe('Base64-encoded file content'),
}).meta({ ref: 'CreateBusinessEntityAttachment' });

export type CreateBusinessEntityAttachment = z.infer<typeof CreateBusinessEntityAttachmentSchema>;
export type CreateBusinessEntityAttachmentDto = CreateBusinessEntityAttachment;
