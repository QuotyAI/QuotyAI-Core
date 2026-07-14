import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { SystemMessage, HumanMessage, MessageContent } from '@langchain/core/messages';
import { createAgent, initChatModel, modelFallbackMiddleware } from 'langchain';
import { BusinessEntityReceiptDoc } from '../../collections/businesses.collections.js';
import { TenantDoc } from '../../collections/users-tenants.collections.js';
import { ReceiptType, PaymentMethod, ImageQuality, TextDensity, OcrInputMode } from '../../schemas/enums.schema.js';
import { ObjectId } from 'mongodb';
import { OcrImageRequestDto } from '../../schemas/businesses/ocr.schema.js';
import { BusinessEntity } from '../../schemas/businesses/business-entities.schema.js';
import { Currency } from '../../handbooks/currencies.handbook.js';
import { z } from 'zod';
import { LangchainInitModelConfigDoc } from '../../collections/byok.collections.js';

class ReceiptExtractionError extends Error {
  constructor(message: string, public readonly context?: Record<string, unknown>) {
    super(message);
    this.name = 'ReceiptExtractionError';
  }
}

class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

const ReceiptSchema = z.object({
  receiptId: z.string().optional(),
  type: z.enum([ReceiptType.INCOME, ReceiptType.EXPENSE]).optional(),
  description: z.string().optional(),
  totalAmount: z.number().optional().default(0),
  currency: z.string().optional(),
  paymentMethod: z.enum([PaymentMethod.CARD, PaymentMethod.DIGITAL, PaymentMethod.CASH]).optional(),
  items: z.array(z.object({
    name: z.string().optional(),
    price: z.number().optional(),
    quantity: z.number().optional(),
    categories: z.array(z.string()).optional(),
  })).optional().default([]),
  ocrConfidence: z.number().min(0).max(1).optional().default(0.5)
});

type Receipt = z.infer<typeof ReceiptSchema>;

const ReceiptExtractionSchema = z.object({
  receipts: z.array(ReceiptSchema)
});

interface ExtractionContext {
  llmConfig: LangchainInitModelConfigDoc;
  tenant: TenantDoc;
  businessEntity: BusinessEntity;
  correlationId: string;
  prompt: string;
  userMessageContent: MessageContent;
  mode: OcrInputMode;
  methodName: string;
  textLength?: number;
  request?: OcrImageRequestDto;
  signal?: AbortSignal;
}

@injectable()
export class AiOcrReceiptsAgentService {
  private readonly logger = getLogger(AiOcrReceiptsAgentService.name);

  constructor() {
    this.logger.info('AiOcrReceiptsAgentService initialized');
  }

  async extractReceiptsFromImage(request: OcrImageRequestDto, llmConfig: LangchainInitModelConfigDoc, tenant: TenantDoc, businessEntity: BusinessEntity, signal?: AbortSignal): Promise<BusinessEntityReceiptDoc[]> {
    const correlationId = this.createCorrelationId();
    this.logger.info(`[${correlationId}] Starting receipt extraction from image for tenant: ${tenant.name} (${tenant._id})`);

    const block = this.toContentBlock(request);
    const userMessageContent: MessageContent = [
      {
        type: 'text',
        text: 'Please extract all receipts from the provided image(s). A single photo may contain multiple receipts - identify and extract each one separately.'
      },
      ...(block ? [block] : [])
    ];

    return this.executeExtraction({
      llmConfig, tenant, businessEntity, correlationId,
      prompt: this.generateReceiptExtractionPrompt(OcrInputMode.IMAGE, tenant, businessEntity),
      userMessageContent,
      mode: OcrInputMode.IMAGE,
      methodName: 'extractReceiptsFromImage',
      request,
      signal
    });
  }

  async extractReceiptsFromText(text: string, llmConfig: LangchainInitModelConfigDoc, tenant: TenantDoc, businessEntity: BusinessEntity, signal?: AbortSignal): Promise<BusinessEntityReceiptDoc[]> {
    const correlationId = this.createCorrelationId();
    this.logger.info(`[${correlationId}] Starting receipt extraction from text for tenant: ${tenant.name} (${tenant._id})`);

    return this.executeExtraction({
      llmConfig, tenant, businessEntity, correlationId,
      prompt: this.generateReceiptExtractionPrompt(OcrInputMode.TEXT, tenant, businessEntity),
      userMessageContent: `Please extract all receipts from the provided text message. The text may contain transaction information, purchase details, or receipt data - identify and extract each transaction separately.\n\nText content:\n${text}`,
      mode: OcrInputMode.TEXT,
      methodName: 'extractReceiptsFromText',
      textLength: text?.length,
      signal
    });
  }

  private async executeExtraction(ctx: ExtractionContext): Promise<BusinessEntityReceiptDoc[]> {
    const methodStartTime = Date.now();
    const { correlationId } = ctx;

    try {
      this.validateInputs(ctx);
      this.logger.debug(`[${correlationId}] Validated input parameters successfully`);

      const agent = await this.initializeAgent(ctx.llmConfig, correlationId);

      this.logger.debug(`[${correlationId}] Invoke LLM`);
      const agentInvokeStartTime = Date.now();
      const response = await agent.invoke({
        messages: [
          new SystemMessage(ctx.prompt),
          new HumanMessage({ content: ctx.userMessageContent })
        ]
      }, { signal: ctx.signal });
      this.logger.debug(`[${correlationId}] LLM invoked (took ${Date.now() - agentInvokeStartTime}ms)`);

      const extractedReceipts = response.structuredResponse
      const receipts = this.transformLlmResponseToDto(extractedReceipts, ctx.businessEntity, ctx.tenant, correlationId);

      const totalItems = receipts.reduce((sum, r) => sum + (r.items?.length || 0), 0);
      this.logger.info(`[${correlationId}] Extracted ${receipts.length} receipts from ${ctx.mode} with ${totalItems} items (${Date.now() - methodStartTime}ms)`);

      return receipts;

    } catch (error) {
      this.handleExtractionError(error, ctx, methodStartTime);
    }
  }

  private validateInputs(ctx: ExtractionContext) {
    if (!ctx.llmConfig?.model) throw new ValidationError('Invalid LLM configuration: missing model');
    if (!ctx.tenant?._id) throw new ValidationError('Invalid tenant: missing ID');
    if (!ctx.businessEntity?._id) throw new ValidationError('Invalid business entity: missing ID');

    if (ctx.mode === 'image') {
      if (!ctx.request || !this.toContentBlock(ctx.request)) throw new ValidationError('Invalid OCR image request');
    } else {
      if (!ctx.textLength) throw new ValidationError('Invalid text input: non-empty string required');
    }
  }

  private async initializeAgent(llmConfig: LangchainInitModelConfigDoc, correlationId: string) {
    this.logger.debug(`[${correlationId}] Initializing LLM: ${llmConfig.model}`);
    const primaryModel = await initChatModel(`${llmConfig.model}`, { ...llmConfig.additionalConfig });
    const modelConfigs = llmConfig.modelConfigs ?? [];
    const middlewares = [];
    for (const cfg of modelConfigs) {
      const model = await initChatModel(cfg.model, { ...cfg.additionalConfig });
      middlewares.push(modelFallbackMiddleware(model));
    }

    return createAgent({
      model: primaryModel,
      middleware: middlewares,
      responseFormat: ReceiptExtractionSchema
    });
  }

  private transformLlmResponseToDto(extractedReceiptsZod: unknown, businessEntity: BusinessEntity, tenant: TenantDoc, correlationId: string): BusinessEntityReceiptDoc[] {
    const extractedReceiptsObj = ReceiptExtractionSchema.parse(extractedReceiptsZod);
    if (!extractedReceiptsObj.receipts.length) {
      this.logger.warn(`[${correlationId}] No receipts found in LLM response`);
      return [];
    }

    return extractedReceiptsObj.receipts.map((extracted: Receipt, index: number) =>
      this.transformSingleReceipt(extracted, index, businessEntity, tenant, correlationId)
    );
  }

  private transformSingleReceipt(
    extracted: Receipt,
    index: number,
    businessEntity: BusinessEntity,
    tenant: TenantDoc,
    correlationId: string
  ): BusinessEntityReceiptDoc {
    const currency = this.determineCurrency(extracted.currency, businessEntity, correlationId, index);
    const validItems = this.processItems(extracted.items, currency, correlationId, index);
    const totalAmount = this.processTotalAmount(extracted.totalAmount, currency, correlationId, index);

    const receipt: BusinessEntityReceiptDoc = {
      _id: new ObjectId(),
      type: extracted.type || ReceiptType.INCOME,
      totalAmount: { amount: totalAmount, currency },
      items: validItems,
      ocrMetadata: {
        imageQuality: this.mapConfidenceToQuality(extracted.ocrConfidence),
        estimatedTextDensity: this.estimateTextDensity(extracted),
        hasVisualElements: false
      },
      createdAt: new Date(),
      paymentMethod: extracted.paymentMethod,
      businessEntityId: businessEntity._id,
      tenantId: tenant._id,
    };

    if (extracted.receiptId) receipt.receiptId = extracted.receiptId;
    if (extracted.description) receipt.description = extracted.description;

    return receipt;
  }

  private determineCurrency(extractedCurrency: string | undefined, businessEntity: BusinessEntity, correlationId: string, index: number): Currency {
    if (extractedCurrency) {
      try {
        return this.validateCurrency(extractedCurrency);
      } catch {
        this.logger.warn(`[${correlationId}] Receipt ${index}: invalid currency "${extractedCurrency}", using store default`);
      }
    }
    return this.getBusinessEntityCurrency(businessEntity);
  }

  private processItems(items: NonNullable<Receipt['items']>, currency: Currency, correlationId: string, receiptIndex: number) {
    return (items || [])
      .filter((item: NonNullable<Receipt['items']>[number], i: number) => {
        if (!item.name || item.price === undefined || isNaN(item.price)) {
          this.logger.warn(`[${correlationId}] Receipt ${receiptIndex}, Item ${i}: Invalid item data, skipping`);
          return false;
        }
        return true;
      })
      .map((item: NonNullable<Receipt['items']>[number]) => ({
        name: item.name!,
        price: { amount: this.adjustAmount(item.price as number, currency), currency },
        quantity: item.quantity || 1,
        categories: Array.isArray(item.categories) ? item.categories : item.categories ? [item.categories] : undefined
      }));
  }

  private processTotalAmount(amount: number | undefined, currency: Currency, correlationId: string, index: number): number {
    return this.adjustAmount(amount || 0, currency);
  }

  private adjustAmount(amount: number, currency: Currency): number {
    if (isNaN(amount)) return 0;
    if (currency === Currency.VND && Math.abs(amount) > 0 && Math.abs(amount) < 3000) {
      return amount * 1000;
    }
    return amount;
  }

  private clampConfidence(confidence: number | undefined): number {
    if (confidence === undefined) return 0.5;
    return Math.max(0, Math.min(1, confidence));
  }

  private mapConfidenceToQuality(confidence: number | undefined): ImageQuality {
    const clampedConfidence = this.clampConfidence(confidence);
    if (clampedConfidence >= 0.9) return ImageQuality.EXCELLENT;
    if (clampedConfidence >= 0.7) return ImageQuality.GOOD;
    if (clampedConfidence >= 0.5) return ImageQuality.FAIR;
    return ImageQuality.POOR;
  }

  private estimateTextDensity(extracted: Receipt): TextDensity {
    const itemCount = extracted.items?.length || 0;
    const hasDescription = !!extracted.description;
    const hasReceiptId = !!extracted.receiptId;
    
    const textComplexity = itemCount + (hasDescription ? 1 : 0) + (hasReceiptId ? 1 : 0);
    
    if (textComplexity >= 5) return TextDensity.HIGH;
    if (textComplexity >= 2) return TextDensity.MEDIUM;
    return TextDensity.LOW;
  }

  private validateCurrency(code: string): Currency {
    const valid = Object.values(Currency);
    if (valid.includes(code as Currency) || valid.includes(code.toUpperCase() as Currency)) {
      return code.toUpperCase() as Currency;
    }
    throw new ValidationError(`Invalid currency: ${code}`);
  }

  private getBusinessEntityCurrency(businessEntity: BusinessEntity): Currency {
    return businessEntity.currency || Currency.USD;
  }

  private createCorrelationId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
  }

  private generateReceiptExtractionPrompt(mode: OcrInputMode, tenant: TenantDoc, businessEntity: BusinessEntity): string {
    const context = this.generateTenantContext(tenant, businessEntity, mode);
    const inputType = mode === 'image' ? 'an image' : 'a text message';
    const businessName = tenant.name || 'the business';
    const defaultCurrency = businessEntity.currency || 'the local currency';

    return `You are an expert AI Accountant and Receipt Scanner.
Your goal is to extract precise financial transaction data from ${inputType} for "${businessName}".

### BUSINESS CONTEXT
${context}

### EXTRACTION RULES
1. **Transaction Type**:
   - **INCOME**: Items sold by "${businessName}" to a customer. Look for "Sales Receipt", "Invoice" from "${businessName}".
   - **EXPENSE**: Items purchased by "${businessName}" from a 3rd party vendor. Look for receipts where "${businessName}" is the payer or not mentioned as the vendor.
   - **Single Number Shortcut**: If text is just a number (e.g. "+500", "-200"), classify as **INCOME (+)** or **EXPENSE (-)**.

2. **Currency**:
   - Detect currency symbol ($, €, £, etc.) or code (USD, EUR, VND).
   - If unambiguous symbol is missing, default to: ${defaultCurrency}.

3. **Items & Totals**:
   - Extract line items with precise names, quantities, and individual prices.
   - **Total Amount**: Must equal the final sum paid (including Tax, Tip, Service Charge).
   - **Ambiguous Total**: If "Total" line is missing/unclear, sum the line items.
   - **Handwritten vs Printed**: Handwritten notes (e.g. corrected totals, tips) take precedence over printed text.
   - **Payment Slips**: If only a credit card slip (total only), create one item named "Transaction Total" or similar.
   - **Single Number**: If just a number, set Total Amount to absolute value.

4. **Corner Cases**:
   - **Promotions/Freebies**: Include items with 0.00 price.
   - **Tax/Tip**: If listed as separate lines, extract as items with category ["Tax"] or ["Tip"].
   - **Unrelated Content**: If input is a menu, flyer, or non-financial text, return empty receipts array.

5. **Confidence Score (0.0 - 1.0)**:
   - 1.0: Perfect clarity, all fields (date, vendor, items, total) visible.
   - 0.8: Readable but minor ambiguity (e.g. missing tax breakout).
   - 0.5: Guessing required for key fields (date, total).
   - <0.4: Illegible or unrelated content.

### OUTPUT SCHEMA (JSON ONLY)
Respond with a SINGLE JSON object. No markdown formatting.
{
  "receipts": [
    {
      "receiptId": "unique_id_from_receipt_or_null",
      "type": "income" | "expense",
      "description": "Brief summary (e.g. 'Dinner with client', 'Office Supplies')",
      "totalAmount": 123.45,
      "currency": "USD",
      "paymentMethod": "CARD" | "CASH" | "DIGITAL" | "TRANSFER",
      "items": [
        { "name": "Item Name", "price": 10.00, "quantity": 1, "categories": ["Food"] }
      ],
      "ocrConfidence": 0.95
    }
  ]
}

If no financial data is found, return { "receipts": [] }.`;
  }

  private generateTenantContext(tenant: TenantDoc, businessEntity: BusinessEntity, contextType: OcrInputMode): string {
    const lines = [
      tenant.name ? `- **Business Name**: ${tenant.name} (Transactions FROM this name are INCOME)` : null,
      tenant.countryCode ? `- **Region**: ${tenant.countryCode} (implies local language/currency)` : null,
      businessEntity.currency ? `- **Store Currency**: ${businessEntity.currency}` : null
    ];

    return lines.filter(Boolean).join('\n');
  }

  private handleExtractionError(error: unknown, ctx: ExtractionContext, startTime: number): never {
    const { correlationId, methodName } = ctx;
    this.logger.debug(`[${ctx.correlationId}] ${methodName} failed`);

    const errorContext = {
      correlationId,
      tenantId: ctx.tenant?._id,
      method: methodName,
      duration: Date.now() - startTime
    };

    if (error instanceof ReceiptExtractionError || error instanceof ValidationError) {
      this.logger.error(`[${correlationId}] ${error.message}`, { ...errorContext, ...error });
      throw error;
    }

    const message = error instanceof Error ? error.message : String(error);
    const wrapped = new ReceiptExtractionError(`Failed to execute ${methodName}: ${message}`, errorContext);
    this.logger.error(`[${correlationId}] ${wrapped.message}`, { ...errorContext, originalError: error });
    throw wrapped;
  }

  toContentBlock(ocrMetadataDto: any): { type: string; image_url: string } | undefined {
    if (ocrMetadataDto.imageDataBase64?.length) {
      return {
        type: "image_url",
        image_url: `data:${ocrMetadataDto.imageMimeType};base64,${ocrMetadataDto.imageDataBase64}`,
      };
    }

    if (ocrMetadataDto.imageUrl?.length) {
      return {
        type: "image_url",
        image_url: ocrMetadataDto.imageUrl,
      };
    }

    return undefined;
  }
}
