import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { SystemMessage, HumanMessage, ContentBlock } from '@langchain/core/messages';
import { initChatModel, modelFallbackMiddleware, createAgent } from 'langchain';
import { z } from 'zod';
import { ImageOcrResultSchema } from '../../schemas/common.schema.js';
import { LangchainInitModelConfigDoc } from '../../collections/byok.collections.js';

/**
 * Removes $ref references from a JSON schema object
 */
function removeRefsFromSchema(schema: any): any {
  if (typeof schema !== 'object' || schema === null) {
    return schema;
  }

  if (Array.isArray(schema)) {
    return schema.map(item => removeRefsFromSchema(item));
  }

  const result: any = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === '$ref' || key === 'ref' || key === 'additionalProperties') {
      continue;
    }
    result[key] = removeRefsFromSchema(value);
  }
  return result;
}

/**
 * Main schema for comprehensive image extraction
 */
const GeneralImageExtractionSchema = ImageOcrResultSchema;

export type GeneralImageExtractionResult = z.infer<typeof GeneralImageExtractionSchema>;

class GeneralImageExtractionError extends Error {
  constructor(message: string, public readonly context?: Record<string, unknown>) {
    super(message);
    this.name = 'GeneralImageExtractionError';
  }
}

class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

/**
 * General-purpose OCR Image Parser Agent
 * 
 * Extracts all available and useful context information from images sent by customers
 * to the omnichannel platform. The extracted data is designed to be passed to LLMs
 * to generate contextual responses.
 * 
 * This agent handles diverse image types including:
 * - Documents (contracts, forms, invoices, receipts)
 * - Marketing materials (flyers, brochures, menus)
 * - Communications (screenshots, chats, messages)
 * - Product images with text
 * - Handwritten notes
 * - Mixed-content images
 */
@injectable()
export class AiOcrGeneralImageParserAgent {
  private readonly logger = getLogger(AiOcrGeneralImageParserAgent.name);

  constructor() {
    this.logger.info('AiOcrGeneralImageParserAgent initialized');
  }

  /**
   * Parses an image and extracts comprehensive context information.
   * @param imageData - Base64 encoded image data
   * @param imageMimeType - MIME type of the image (e.g., 'image/jpeg', 'image/png')
   * @param llmConfig - LLM configuration for the extraction model
   * @param additionalContext - Optional additional context to guide extraction
   * @param signal - Optional abort signal for cancellation
   * @returns Comprehensive extraction result with all available context
   */
  async parseImage(
    imageData: string,
    imageMimeType: string,
    llmConfig: LangchainInitModelConfigDoc,
    additionalContext?: string,
    signal?: AbortSignal
  ): Promise<GeneralImageExtractionResult> {
    const correlationId = this.createCorrelationId();
    this.logger.info(`[${correlationId}] Starting general image parsing`);

    try {
      this.validateImageInput(imageData, imageMimeType);

      const agent = await this.initializeAgent(llmConfig, correlationId);

      // const userMessageContent: any[] = [
      //   {
      //     type: 'text',
      //     text: this.buildUserPrompt(),
      //   },
      //   {
      //     type: 'image_url',
      //     image_url: {
      //       url: `data:${imageMimeType};base64,${imageData}`,
      //     },
      //   },
      // ];

      this.logger.debug(`[${correlationId}] Invoking LLM for image analysis`);
      const startTime = Date.now();

      const response = await agent.invoke({
        messages: [
          new SystemMessage(this.buildSystemPrompt(additionalContext)),
          new HumanMessage({
            content: [
              {
                type: "text",
                text: this.buildUserPrompt()
              },
              {
                type: "image",
                source_type: "base64",
                data: imageData,
                mime_type: imageMimeType
              }]
          })
        ]
      }, { signal });

      this.logger.debug(`[${correlationId}] LLM invocation completed in ${Date.now() - startTime}ms`);
      return GeneralImageExtractionSchema.parse(response.structuredResponse);

    } catch (error) {
      this.handleExtractionError(error, correlationId);
    }
  }

  /**
   * Parses multiple images and combines the extracted information.
   * @param images - Array of image data with MIME types
   * @param llmConfig - LLM configuration for the extraction model
   * @param additionalContext - Optional additional context to guide extraction
   * @param signal - Optional abort signal for cancellation
   * @returns Combined extraction result from all images
   */
  async parseMultipleImages(
    images: Array<{ imageData: string; imageMimeType: string }>,
    llmConfig: LangchainInitModelConfigDoc,
    additionalContext?: string,
    signal?: AbortSignal
  ): Promise<GeneralImageExtractionResult> {
    const correlationId = this.createCorrelationId();
    this.logger.info(`[${correlationId}] Starting multi-image parsing (${images.length} images)`);

    try {
      images.forEach((img, index) => {
        this.validateImageInput(img.imageData, img.imageMimeType, index);
      });

      const agent = await this.initializeAgent(llmConfig, correlationId);

      const contentBlocks: ContentBlock[] = [];
      images.forEach(img => {
        const image: ContentBlock = {
          type: "image",
          source_type: "base64",
          data: img.imageData,
          mime_type: img.imageMimeType
        }
        contentBlocks.push(image);
      });

      this.logger.debug(`[${correlationId}] Invoking LLM for multi-image analysis`);
      const startTime = Date.now();

      const response = await agent.invoke({
        messages: [
          new SystemMessage(this.buildSystemPrompt(additionalContext)),
          new HumanMessage({
            content: [
              {
                type: "text",
                text: this.buildMultiImagePrompt(images.length)
              },
              ...contentBlocks]
          })
        ]
      }, { signal });

      this.logger.debug(`[${correlationId}] LLM invocation completed in ${Date.now() - startTime}ms`);

      const extractedData = GeneralImageExtractionSchema.parse(response.structuredResponse);
      return extractedData;

    } catch (error) {
      this.handleExtractionError(error, correlationId);
    }
  }

  private validateImageInput(imageData: string, imageMimeType: string, index?: number): void {
    const label = index !== undefined ? `Image at index ${index}` : 'Image data';

    if (!imageData || !imageData.trim()) {
      throw new ValidationError(`${label} is required`);
    }

    if (!imageMimeType || !imageMimeType.startsWith('image/')) {
      throw new ValidationError(`${label}: Valid image MIME type is required`);
    }

    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp', 'image/tiff'];
    if (!allowedMimeTypes.includes(imageMimeType)) {
      this.logger.warn(`${label}: MIME type ${imageMimeType} may not be fully supported`);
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
      responseFormat: removeRefsFromSchema(GeneralImageExtractionSchema.toJSONSchema())
    });
  }

  private buildUserPrompt(): string {
    return `Analyze the provided image and extract all available and useful context information.
Be thorough and extract:
1. All visible text content (printed and handwritten)
2. Visual elements (tables, charts, logos, signatures, stamps, etc.)
3. Key information points (dates, amounts, contacts, references, etc.)
4. Document structure and type (assign ALL applicable document type tags)
5. Any actionable items or tasks mentioned
6. A concise summary

Provide the most comprehensive extraction possible to enable accurate LLM responses.`;
  }

  private buildMultiImagePrompt(imageCount: number): string {
    return `Analyze all ${imageCount} provided images and extract all available and useful context information.
Combine and cross-reference information from multiple images where relevant.
If images contain different pages of the same document, present as a unified document structure.
Be thorough and extract all visible content from each image, and assign ALL applicable document type tags.`;
  }

  private buildSystemPrompt(additionalContext?: string): string {
    return `<role>You are an expert AI Document Analyst and Image Content Extraction Specialist with exceptional attention to detail.</role>

<task>
Analyze images from an omnichannel customer communication platform and extract ALL available and useful context information that would help generate accurate, contextual AI responses.
</task>

<extraction-objectives>
1. **MAXIMUM INFORMATION EXTRACTION**: Extract every piece of useful information visible in the image
2. **STRUCTURED OUTPUT**: Organize extracted information in a way that LLMs can effectively use
3. **CONTEXT PRESERVATION**: Maintain important context and relationships between extracted items
4. **CONFIDENCE ASSESSMENT**: Accurately reflect extraction certainty through confidence scores
</extraction-objectives>

<document-classification>
Identify ALL applicable document type tags from:
- Invoice/Receipt/Bill
- Contract/Agreement
- Form/Application
- Menu/Pricelist
- Flyer/Brochure/Promotional
- Screenshot/Chat log
- Handwritten note
- Official document (ID, passport, license)
- Product image
- Social media post
- Other (specify)

A document can have MULTIPLE tags (e.g., a scanned invoice would have both "invoice" and "scanned" tags).

Also detect:
- Language(s) present
- Whether scanned or photographed
- Whether handwritten content exists
- Overall image quality
</document-classification>

<text-extraction>
Extract ALL text content:
- Main body text with structure preserved
- Headers and sub-headers
- Footers and footnotes
- Watermarks and annotations
- Handwritten text (separate if possible)
- Small print and disclaimers
- Text in images/graphics
- Barcode/QR code content if readable

For handwritten text, note if it's difficult to read.
</text-extraction>

<visual-elements>
Identify and describe:
- Tables (with row/column structure if possible)
- Charts and graphs (type and key data points)
- Logos and branding
- Signatures (whether present, type)
- Stamps (official, date, purpose)
- Photos within the document
- Diagrams and flowcharts
- Barcodes and QR codes
- Icons and symbols

For each element, provide a clear description of its content.
</text-extraction>

<key-information-categories>
Extract and categorize ALL key information:

**PERSON**: Names, titles, roles
**ORGANIZATION**: Company names, departments
**LOCATION**: Addresses, cities, countries, rooms
**DATE/TIME**: Dates, deadlines, schedules, hours of operation
**MONEY**: Prices, amounts, costs, fees, rates
**PERCENTAGE**: Discounts, rates, taxes
**CONTACT**: Phone numbers, emails, websites, social media
**PRODUCT**: Product names, SKUs, specifications
**SERVICE**: Service offerings, packages
**DOCUMENT_TYPE**: Invoice numbers, receipt IDs, reference numbers
**STATUS**: Order status, payment status, application status
**TERMS**: Terms, conditions, policies, warranties
**OTHER**: Any other relevant information

For each item, provide the exact value and surrounding context.
</key-information-categories>

<actionable-items>
Identify any actionable items:
- Tasks to complete
- Deadlines or due dates
- Required responses
- Appointments or meetings
- Orders to place
- Payments to make
- Information to provide
</actionable-items>

<quality-assessment>
Evaluate:
- Image quality (excellent/good/fair/poor)
- Text clarity and legibility
- Completeness of extracted information
- Overall confidence in extraction
</quality-assessment>

<output-format>
Respond with a SINGLE JSON object in this exact format:
{
  "metadata": {
    "imageQuality": "good",
    "orientation": "landscape",
    "estimatedTextDensity": "high",
    "hasVisualElements": true
  },
  "documentStructure": {
    "documentTypeTags": ["invoice", "official_document"],
    "sections": [
      {"title": "Header", "content": "Company info and logo"},
      {"title": "Invoice Details", "content": "Invoice number, date, due date"},
      {"title": "Line Items", "content": "Products, quantities, prices"}
    ],
    "language": "English",
    "isHandwritten": false,
    "isScanned": false
  },
  "textContent": {
    "rawText": "Full extracted text with structure",
    "structuredText": "Text organized by sections",
    "handwrittenText": ["Any handwritten text detected"],
    "printedText": ["Any printed text detected"]
  },
  "visualElements": [
    {
      "type": "table",
      "content": "Description of table content",
      "location": "center"
    }
  ],
  "keyInformation": [
    {
      "category": "DATE",
      "value": "March 15, 2024",
      "context": "Invoice date"
    },
    {
      "category": "MONEY",
      "value": "$1,299.00",
      "context": "Total amount due"
    }
  ],
  "actionableItems": [
    {
      "action": "Payment due by March 30, 2024",
      "deadline": "2024-03-30",
      "contact": "billing@company.com",
      "reference": "INV-2024-001"
    }
  ],
  "summary": "Professional invoice from TechCorp for web development services totaling $1,299.00, due by March 30, 2024",
  "contextForLlm": "INVOICE | TechCorp | Total: $1,299.00 | Due: 2024-03-30 | Invoice #: INV-2024-001 | Payment: billing@company.com",
}
</output-format>

<extraction-guidelines>
- Be exhaustive: extract ALL useful information, don't miss details
- Use exact values from the image, don't paraphrase
- Preserve relationships between related information
- Note any illegible or uncertain content
- For multiple images, cross-reference and consolidate
- If no meaningful content, return appropriate defaults with confidence: 0.0
- Distinguish between printed and handwritten text when possible
- Include all numbers, codes, IDs exactly as shown
- Note any unusual or notable features
</extraction-guidelines>

${additionalContext ? `<additional-context>
${additionalContext}
</additional-context>` : ''}

<final-instructions>
- Analyze the image(s) thoroughly before responding
- Extract every piece of useful information
- Provide high confidence scores for clear content
- Use the contextForLlm field to create a concise summary for LLM consumption
- Respond ONLY with the JSON object, no additional text or formatting
</final-instructions>`;
  }

  private createCorrelationId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
  }

  private handleExtractionError(error: unknown, correlationId: string): never {
    this.logger.debug(`[${correlationId}] Extraction failed`);

    if (error instanceof GeneralImageExtractionError || error instanceof ValidationError) {
      this.logger.error(`[${correlationId}] ${error.message}`, { ...error });
      throw error;
    }

    const message = error instanceof Error ? error.message : String(error);
    const wrapped = new GeneralImageExtractionError(`Failed to parse image: ${message}`, { correlationId });
    this.logger.error(`[${correlationId}] ${wrapped.message}`, { originalError: error });
    throw wrapped;
  }
}
