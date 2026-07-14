import { z } from 'zod';
import { CurrencySchema, ReceiptTypeSchema, PaymentMethodSchema, ReceiptActionSchema } from '../enums.schema.js';
import { ImageOcrMetadataSchema, MoneySchema, MongoDbIdParamSchema } from '../common.schema.js';

// Receipt Menu Item schema (defined second)
export const ReceiptMenuItemSchema = z.object({
    name: z.string(),
    price: MoneySchema.optional(),
    quantity: z.number().optional(),
    categories: z.array(z.string()).optional(),
}).meta({ ref: 'ReceiptMenuItem' });
export type ReceiptMenuItem = z.infer<typeof ReceiptMenuItemSchema>;

/**
 * Receipt schema
 */
export const ReceiptSchema = z.object({
    _id: MongoDbIdParamSchema,
    tenantId: MongoDbIdParamSchema,
    businessEntityId: MongoDbIdParamSchema,
    receiptDate: z.string().optional(),
    receiptType: ReceiptTypeSchema.optional(),
    receiptId: z.string().optional().meta({ description: 'Optional extracted receipt ID' }),
    type: ReceiptTypeSchema.optional(), // Backward compatibility alias
    totalAmount: MoneySchema.optional().meta({ description: 'Total amount with currency' }),
    items: z.array(ReceiptMenuItemSchema).optional().meta({ description: 'Receipt line items' }),
    amount: z.number().optional(),
    currency: CurrencySchema.optional(),
    description: z.string().optional(),
    vendorName: z.string().optional(),
    ocrProcessed: z.boolean().optional(),
    rawOcrData: z.record(z.string(), z.unknown()).optional(),
    ocrMetadata: ImageOcrMetadataSchema.optional(),
    sourceImageBase64: z.string().optional().meta({ description: 'Source image data as base64' }),
    sourceImageUrl: z.string().optional().meta({ description: 'Source image URL' }),
    createdAt: z.date().meta({ description: 'Creation date', format: 'date-time' }),
    updatedAt: z.date().optional(),
    deletedAt: z.date().optional(),
    receiptDateTime: z.date().optional(),
    paymentMethod: PaymentMethodSchema.optional(),
    chatwootMessageId: z.number().optional(),
    chatwootConversationId: z.number().optional(),
    incompleteRemindersCount: z.number().optional(),
    incompleteReminderSentAt: z.date().optional(),
}).strip().meta({ ref: 'Receipt' });

/**
 * Create Receipt request schema
 */
export const CreateReceiptSchema = z.object({
    businessEntityId: MongoDbIdParamSchema,
    receiptId: z.string().optional(),
    receiptDate: z.string().optional(),
    receiptType: ReceiptTypeSchema.optional(),
    type: ReceiptTypeSchema.optional(),
    amount: z.number().optional(),
    currency: CurrencySchema.optional(),
    totalAmount: MoneySchema.optional(),
    items: z.array(ReceiptMenuItemSchema).optional(),
    description: z.string().optional(),
    vendorName: z.string().optional(),
}).meta({ ref: 'CreateReceipt' });

/**
 * Update Receipt request schema
 */
export const UpdateReceiptSchema = z.object({
    receiptDate: z.string().optional(),
    receiptType: ReceiptTypeSchema.optional(),
    amount: z.number().optional(),
    currency: CurrencySchema.optional(),
    description: z.string().optional(),
    vendorName: z.string().optional(),
}).meta({ ref: 'UpdateReceipt' });

/**
 * OCR Receipt request schema
 */
export const OcrReceiptSchema = z.object({
    businessEntityId: MongoDbIdParamSchema,
    imageDataBase64: z.string(),
    imageMimeType: z.string(),
}).meta({ ref: 'OcrReceipt' });

// Type exports
export type Receipt = z.infer<typeof ReceiptSchema>;
export type CreateReceipt = z.infer<typeof CreateReceiptSchema>;
export type UpdateReceipt = z.infer<typeof UpdateReceiptSchema>;
export type OcrReceipt = z.infer<typeof OcrReceiptSchema>;

// Receipt with Money object (legacy-compatible)
export const ReceiptWithMoneySchema = ReceiptSchema.extend({
    totalAmount: MoneySchema.optional(),
    items: z.array(ReceiptMenuItemSchema).optional(),
}).strip().meta({ ref: 'ReceiptWithMoney' });
export type ReceiptWithMoney = z.infer<typeof ReceiptWithMoneySchema>;

// Receipt Updates schema for modifications
export const ReceiptUpdatesSchema = z.object({
    receiptDate: z.string().optional(),
    receiptType: ReceiptTypeSchema.optional(),
    type: ReceiptTypeSchema.optional(), // Backward compatibility alias
    totalAmount: MoneySchema.optional(),
    items: z.array(ReceiptMenuItemSchema).optional(),
    businessEntityId: MongoDbIdParamSchema.optional(),
}).meta({ ref: 'ReceiptUpdates' });
export type ReceiptUpdates = z.infer<typeof ReceiptUpdatesSchema>;

// Receipt Modification Request schema
export const ReceiptModificationRequestSchema = z.object({
    action: ReceiptActionSchema,
    receiptId: MongoDbIdParamSchema,
    updates: ReceiptUpdatesSchema.optional(),
}).meta({ ref: 'ReceiptModificationRequest' });
export type ReceiptModificationRequest = z.infer<typeof ReceiptModificationRequestSchema>;

// DTO Aliases for backward compatibility
export type ReceiptDto = ReceiptWithMoney;
export type ReceiptUpdatesDto = ReceiptUpdates;
export type ReceiptModificationRequestDto = ReceiptModificationRequest;
