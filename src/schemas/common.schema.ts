import { z } from 'zod';
import { SortOrderSchema, UnifiedInboxChannelTypeSchema, InboxBridgeType, NativeInboxChannelType, LlmMessageRoleSchema, LlmMessageRole, ImageQualitySchema, ImageOrientationSchema, TextDensitySchema, ImageOcrVisualElementTypeSchema, ImageOcrKeyInformationCategorySchema } from './enums.schema.js';
import { ObjectId } from 'mongodb';

/**
 * Enum for all possible document type tags that can be extracted from images
 */
export enum ImageOcrDocumentTypeTag {
    INVOICE = 'invoice',
    RECEIPT = 'receipt',
    BILL = 'bill',
    CONTRACT = 'contract',
    AGREEMENT = 'agreement',
    FORM = 'form',
    APPLICATION = 'application',
    MENU = 'menu',
    PRICELIST = 'pricelist',
    FLYER = 'flyer',
    BROCHURE = 'brochure',
    PROMOTIONAL = 'promotional',
    SCREENSHOT = 'screenshot',
    CHAT_LOG = 'chat_log',
    HANDWRITTEN_NOTE = 'handwritten_note',
    OFFICIAL_DOCUMENT = 'official_document',
    ID_CARD = 'id_card',
    PASSPORT = 'passport',
    LICENSE = 'license',
    PRODUCT_IMAGE = 'product_image',
    SOCIAL_MEDIA_POST = 'social_media_post',
    LETTER = 'letter',
    MEMO = 'memo',
    REPORT = 'report',
    PRESENTATION = 'presentation',
    SPREADSHEET = 'spreadsheet',
    CERTIFICATE = 'certificate',
    TICKET = 'ticket',
    COUPON = 'coupon',
    BUSINESS_CARD = 'business_card',
    LABEL = 'label',
    PACKAGING = 'packaging',
    MAP = 'map',
    DIAGRAM = 'diagram',
    CHART = 'chart',
    PHOTO = 'photo',
    ARTWORK = 'artwork',
    OTHER = 'other',
}

/**
 * Pagination parameters schema
 */
export const PaginationParamsSchema = z.object({
    page: z.string().or(z.number()).optional().meta({
        description: 'Page number (default: 1)',
        example: '1',
    }),
    limit: z.string().or(z.number()).optional().meta({
        description: 'Items per page (default: 20, max: 100)',
        example: '20',
    }),
    sort: z.string().optional().meta({
        description: 'Sort field',
        example: 'createdAt',
    }),
    order: SortOrderSchema.optional().meta({
        description: 'Sort order',
        example: 'desc',
    }),
}).meta({ ref: 'PaginationParams' });

/**
 * Date range schema
 */
export const DateRangeSchema = z.object({
    startDate: z.string().meta({
        description: 'Start date in ISO format',
        example: '2024-01-01',
    }),
    endDate: z.string().meta({
        description: 'End date in ISO format',
        example: '2024-12-31',
    }),
}).meta({ ref: 'DateRange' });

/**
 * ID parameter schema for path parameters
 */
const objectIdRegex = /^[0-9a-fA-F]{24}$/;

function createMongoDbIdSchema(fieldName?: string) {
    return z.string().or(z.instanceof(ObjectId))
        .transform((val, ctx) => {
            if (typeof val === 'string') {
                // Validate it's a valid 24-char hex string before creating ObjectId
                if (!objectIdRegex.test(val)) {
                    const field = fieldName ? ` (field: "${fieldName}")` : '';
                    ctx.addIssue({
                        code: z.ZodIssueCode.custom,
                        message: `Invalid ObjectId format: "${val}"${field}. Must be a 24 character hex string.`
                    });
                    return z.NEVER;
                }
                try {
                    return new ObjectId(val);
                } catch (error) {
                    const field = fieldName ? ` (field: "${fieldName}")` : '';
                    ctx.addIssue({
                        code: z.ZodIssueCode.custom,
                        message: `Failed to create ObjectId from: "${val}"${field}. Error: ${error instanceof Error ? error.message : String(error)}`
                    });
                    return z.NEVER;
                }
            }
            return val;
        })
        .meta({ description: fieldName ? `ID - ${fieldName}` : 'ID' });
}

export const MongoDbIdParamSchema = createMongoDbIdSchema();

/** Generic string-keyed map — Zod equivalent of langsmith's `KVMap` (`Record<string, any>`). */
export const KVMapSchema = z.record(z.string(), z.unknown());
export type KVMap = z.infer<typeof KVMapSchema>;

// Export the factory function for creating schemas with field name context
export { createMongoDbIdSchema };
export const SuccessResponseSchema = z.object({
    success: z.boolean().meta({
        description: 'Whether the operation was successful',
        example: true,
    }),
    message: z.string().optional().meta({
        description: 'Success message',
        example: 'Operation completed successfully',
    }),
}).meta({ ref: 'SuccessResponse' });

/**
 * Operation result schema
 */
export const OperationSuccessSchema = z.object({
    success: z.boolean().meta({
        description: 'Whether the operation was successful',
        example: true,
    }),
}).meta({ ref: 'OperationSuccess' });

/**
 * Paginated response schema
 */
export const PaginatedResponseSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
    z.object({
        data: z.array(itemSchema).meta({
            description: 'Array of items',
        }),
        pagination: z.object({
            page: z.number().meta({ description: 'Current page' }),
            limit: z.number().meta({ description: 'Items per page' }),
            total: z.number().meta({ description: 'Total items' }),
            totalPages: z.number().meta({ description: 'Total pages' }),
        }).meta({ description: 'Pagination info' }),
    }).meta({ ref: 'PaginatedResponse' });

// Type exports
export type PaginationParams = z.infer<typeof PaginationParamsSchema>;
export type DateRange = z.infer<typeof DateRangeSchema>;
export type IdParam = z.infer<typeof MongoDbIdParamSchema>;
export type SuccessResponse = z.infer<typeof SuccessResponseSchema>;
export type OperationSuccess = z.infer<typeof OperationSuccessSchema>;

/**
 * OCR Metadata schema - for image quality and extraction metadata
 */
export const ImageOcrMetadataSchema = z.object({
    imageQuality: ImageQualitySchema.meta({ description: 'Quality assessment of the image' }),
    orientation: ImageOrientationSchema.optional().meta({ description: 'Image orientation' }),
    estimatedTextDensity: TextDensitySchema.meta({ description: 'Amount of text content' }),
    hasVisualElements: z.boolean().meta({ description: 'Whether visual elements are present' }),
}).meta({ ref: 'ImageOcrOcrMetadata' });
export type ImageOcrMetadata = z.infer<typeof ImageOcrMetadataSchema>;

/**
 * Document Section schema
 */
export const ImageOcrDocumentSectionSchema = z.object({
    title: z.string().meta({ description: 'Section title or header' }),
    content: z.string().meta({ description: 'Summary of section content' }),
}).meta({ ref: 'ImageOcrDocumentSection' });
export type ImageOcrDocumentSection = z.infer<typeof ImageOcrDocumentSectionSchema>;

/**
 * Document Structure schema
 */
export const ImageOcrDocumentStructureSchema = z.object({
    documentTypeTags: z.array(z.enum(ImageOcrDocumentTypeTag)).meta({ description: 'Type(s) of document (e.g., invoice, receipt, contract, form, flyer, menu, etc.)' }),
    numberOfPages: z.number().optional().meta({ description: 'If multi-page document, estimated number of pages' }),
    sections: z.array(ImageOcrDocumentSectionSchema).optional().meta({ description: 'Logical sections identified in the document' }),
    language: z.string().optional().meta({ description: 'Primary language detected' }),
    isHandwritten: z.boolean().optional().meta({ description: 'Whether handwritten content is present' }),
    isScanned: z.boolean().optional().meta({ description: 'Whether this appears to be a scanned document' }),
}).meta({ ref: 'ImageOcrDocumentStructure' });
export type ImageOcrDocumentStructure = z.infer<typeof ImageOcrDocumentStructureSchema>;

/**
 * Extracted Text Content schema
 */
export const ImageOcrExtractedTextContentSchema = z.object({
    rawText: z.string().meta({ description: 'All visible text extracted from the image, preserving order and structure' }),
    structuredText: z.string().optional().meta({ description: 'Text organized into logical sections with headers' }),
    handwrittenText: z.array(z.string()).optional().meta({ description: 'Any handwritten text detected separately' }),
    printedText: z.array(z.string()).optional().meta({ description: 'Any printed/typed text detected separately' }),
}).meta({ ref: 'ImageOcrExtractedTextContent' });
export type ImageOcrExtractedTextContent = z.infer<typeof ImageOcrExtractedTextContentSchema>;

/**
 * Visual Element schema
 */
export const ImageOcrVisualElementSchema = z.object({
    type: ImageOcrVisualElementTypeSchema.meta({ description: 'Type of visual element' }),
    content: z.string().meta({ description: 'Description or content of the visual element' }),
    location: z.string().optional().meta({ description: 'General location in the image (e.g., "top-right", "bottom-left")' }),
}).meta({ ref: 'ImageOcrVisualElement' });
export type ImageOcrVisualElement = z.infer<typeof ImageOcrVisualElementSchema>;

/**
 * Key Information schema
 */
export const ImageOcrKeyInformationSchema = z.object({
    category: ImageOcrKeyInformationCategorySchema.meta({ description: 'Category of the key information' }),
    value: z.string().meta({ description: 'The extracted value' }),
    context: z.string().optional().meta({ description: 'Surrounding context or description' }),
}).meta({ ref: 'ImageOcrKeyInformation' });
export type ImageOcrKeyInformation = z.infer<typeof ImageOcrKeyInformationSchema>;

/**
 * Actionable Item schema
 */
export const ImageOcrActionableItemSchema = z.object({
    action: z.string().meta({ description: 'The action or task identified' }),
    deadline: z.string().optional().meta({ description: 'Any deadline or due date associated' }),
    contact: z.string().optional().meta({ description: 'Contact information for the action' }),
    reference: z.string().optional().meta({ description: 'Any reference number or ID' }),
}).meta({ ref: 'ImageOcrActionableItem' });
export type ImageOcrActionableItem = z.infer<typeof ImageOcrActionableItemSchema>;

/**
 * OCR Result schema - comprehensive image extraction result
 */
export const ImageOcrResultSchema = z.object({
    metadata: ImageOcrMetadataSchema.meta({ description: 'Metadata about the image and extraction quality' }),
    documentStructure: ImageOcrDocumentStructureSchema.meta({ description: 'Analysis of document structure and type' }),
    textContent: ImageOcrExtractedTextContentSchema.meta({ description: 'Extracted text content from the image' }),
    visualElements: z.array(ImageOcrVisualElementSchema).optional().meta({ description: 'Detected visual elements' }),
    keyInformation: z.array(ImageOcrKeyInformationSchema).meta({ description: 'Key information points extracted' }),
    actionableItems: z.array(ImageOcrActionableItemSchema).optional().meta({ description: 'Any actionable items or tasks identified' }),
    summary: z.string().meta({ description: 'Brief summary of what the image contains' }),
    contextForLlm: z.string().meta({ description: 'Structured context information formatted for LLM consumption' }),
}).meta({ ref: 'ImageOcrResult' });
export type ImageOcrResult = z.infer<typeof ImageOcrResultSchema>;

/**
 * Money schema for amounts with currency
 */
export const MoneySchema = z.object({
    amount: z.number().optional(),
    currency: z.string().optional(),
}).meta({ ref: 'Money' });
export type Money = z.infer<typeof MoneySchema>;

/**
 * Unified conversation ID schema - combines channel type and conversation ID
 */
export const UnifiedConversationIdSchema = z.object({
    channel: UnifiedInboxChannelTypeSchema.meta({
        description: 'Channel type for the conversation',
        example: 'whatsapp',
    }),
    value: z.string().meta({
        description: 'Conversation ID Value',
        example: '1234567890',
    }),
}).meta({ ref: 'UnifiedConversationId' });

export type UnifiedConversationId = z.infer<typeof UnifiedConversationIdSchema>;

export const ChatwootConversationIdSchema = UnifiedConversationIdSchema
    .refine(data => data.channel === InboxBridgeType.CHATWOOT, {
        message: "Conversation is not a Chatwoot channel",
    })
    .transform(data => parseInt(data.value));

export const LlmConversationHistoryMessageSchema = z.object({
    messageContent: z.string().meta({ description: 'Message content' }),
    role: LlmMessageRoleSchema.meta({ description: 'Message role' }),
    createdAt: z.coerce.date().optional().meta({ description: 'Message timestamp' }),
}).meta({ ref: 'LlmConversationHistoryMessage' });

export type LlmConversationHistoryMessage = z.infer<typeof LlmConversationHistoryMessageSchema>;
