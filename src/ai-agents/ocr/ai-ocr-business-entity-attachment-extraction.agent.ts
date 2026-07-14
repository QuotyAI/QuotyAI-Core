import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { initChatModel, modelFallbackMiddleware, createAgent } from 'langchain';
import { z } from 'zod';
import { AttachmentImageExtractionRequestDto, ExtractedAttachmentImageDto } from '../../schemas/businesses/ocr.schema.js';
import { LangchainInitModelConfigDoc } from '../../collections/byok.collections.js';

class OcrBusinessEntityAttachmentExtractionError extends Error {
  constructor(message: string, public readonly context?: Record<string, unknown>) {
    super(message);
    this.name = 'AttachmentImageExtractionError';
  }
}

class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

const ExtractedEntitySchema = z.object({
  type: z.string().min(1),
  value: z.string().min(1)
});

const AttachmentImageExtractionSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  fullText: z.string(),
  entities: z.array(ExtractedEntitySchema)
});

@injectable()
export class AiOcrBusinessEntityAttachmentExtractionAgent {
  private readonly logger = getLogger(AiOcrBusinessEntityAttachmentExtractionAgent.name);

  constructor() {
    this.logger.info('AiAttachmentImagesAgentService initialized');
  }

  async extractAttachmentImageMetadata(request: AttachmentImageExtractionRequestDto, llmConfig: LangchainInitModelConfigDoc, signal?: AbortSignal): Promise<ExtractedAttachmentImageDto> {
    const correlationId = this.createCorrelationId();
    const imageCount = request.images ? request.images.length : (request.imageData ? 1 : 0);
    this.logger.info(`[${correlationId}] Starting attachment image extraction (${imageCount} images)`);

    try {
      this.validateRequest(request);

      const agent = await this.initializeAgent(llmConfig, correlationId);

      const userMessageContent: any[] = [
        {
          type: 'text',
          text: 'Please analyze the provided image(s) and extract the requested information in the specified JSON format. If multiple images are provided, combine the information from all of them into a single coherent response.'
        }
      ];

      if (request.images && request.images.length > 0) {
        request.images.forEach(img => {
          userMessageContent.push({
            type: 'image_url',
            image_url: {
              url: `data:${img.imageMimeType};base64,${img.imageData}`,
            },
          });
        });
      } else if (request.imageData && request.imageMimeType) {
        userMessageContent.push({
          type: 'image_url',
          image_url: {
            url: `data:${request.imageMimeType};base64,${request.imageData}`,
          },
        });
      }

      this.logger.debug(`[${correlationId}] Invoking LLM for image analysis`);
      const startTime = Date.now();

      const response = await agent.invoke({
        messages: [
          new SystemMessage(this.generateExtractionPrompt(request.additionalContext)),
          new HumanMessage({ content: userMessageContent })
        ]
      }, { signal });

      this.logger.debug(`[${correlationId}] LLM invocation completed in ${Date.now() - startTime}ms`);

      const extractedData = response.structuredResponse;
      return extractedData;

    } catch (error) {
      this.handleExtractionError(error, correlationId);
    }
    throw new Error('Unreachable');
  }

  private validateRequest(request: AttachmentImageExtractionRequestDto): void {
    if (request.images && request.images.length > 0) {
      request.images.forEach((img, index) => {
        if (!img.imageData || !img.imageData.trim()) {
          throw new ValidationError(`Image data at index ${index} is required`);
        }
        if (!img.imageMimeType || !img.imageMimeType.startsWith('image/')) {
          throw new ValidationError(`Valid image MIME type at index ${index} is required`);
        }
      });
    } else {
      if (!request.imageData || !request.imageData.trim()) {
        throw new ValidationError('Image data is required');
      }
      if (!request.imageMimeType || !request.imageMimeType.startsWith('image/')) {
        throw new ValidationError('Valid image MIME type is required');
      }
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
      responseFormat: AttachmentImageExtractionSchema
    });
  }

  private generateExtractionPrompt(additionalContext?: string): string {
    return `<role>You are an expert AI Document Analyst and Image Content Extractor specializing in analyzing various types of documents and images to extract structured information.</role>

<task>Analyze the provided image and extract the following information:

1. **Name**: Generate a concise, descriptive title/name for the document (max 100 characters)
2. **Description**: Provide a brief summary of what the document contains and its purpose (max 500 characters)
3. **Full Text**: Extract all readable text content from the image, maintaining proper formatting and structure
4. **Entities**: Identify and extract named entities such as:
   - PERSON: Names of people
   - ORGANIZATION: Company names, institutions
   - LOCATION: Places, addresses, cities, countries
   - DATE: Dates in various formats
   - MONEY: Monetary amounts with currencies
   - PERCENT: Percentage values
   - EMAIL: Email addresses
   - PHONE: Phone numbers
   - URL: Web addresses
   - OTHER: Any other significant entities

For each entity, provide:
- type: The entity category (use the exact types listed above)
- value: The actual text of the entity

5. **Overall Confidence**: A score indicating how confident you are in the overall extraction quality</task>

<extraction-guidelines>
- **Text Extraction**: Capture all visible text, including headers, footers, watermarks, and small print
- **Entity Recognition**: Be comprehensive but avoid false positives - only extract entities that are clearly identifiable
- **Formatting Preservation**: Maintain paragraph breaks, lists, and table structures in the full text where possible
- **Language Detection**: Handle multiple languages if present in the image
- **Quality Assessment**: Consider image quality, text clarity, and legibility when assigning confidence scores
- **Context Awareness**: Use document type and layout to inform entity classification
</extraction-guidelines>

<output-format>
Respond with a SINGLE JSON object in this exact format:
{
  "name": "Document Title",
  "description": "Brief description of the document content and purpose",
  "fullText": "Complete extracted text content with formatting preserved where possible",
  "entities": [
    {
      "type": "PERSON",
      "value": "John Smith"
    },
    {
      "type": "ORGANIZATION",
      "value": "ABC Corporation"
    }
  ]
}
</output-format>

<examples>
**Example 1 - Business Card:**
{
  "name": "John Smith Business Card",
  "description": "Contact information for John Smith, Senior Developer at TechCorp",
  "fullText": "John Smith\\nSenior Developer\\nTechCorp Inc.\\njohn.smith@techcorp.com\\n+1 (555) 123-4567\\n123 Main St, Anytown, USA",
  "entities": [
    {"type": "PERSON", "value": "John Smith"},
    {"type": "ORGANIZATION", "value": "TechCorp Inc."},
    {"type": "EMAIL", "value": "john.smith@techcorp.com"},
    {"type": "PHONE", "value": "+1 (555) 123-4567"},
    {"type": "LOCATION", "value": "123 Main St, Anytown, USA"}
  ]
}

**Example 2 - Invoice:**
{
  "name": "Office Supplies Invoice - March 2024",
  "description": "Invoice from Staples for office supplies purchase totaling $156.78",
  "fullText": "STAPLES INVOICE\\nInvoice #: INV-2024-001\\nDate: March 15, 2024\\n\\nItems:\\n- 2x Notebooks @ $12.99 each = $25.98\\n- 1x Printer Paper @ $45.99 = $45.99\\n- 5x Pens @ $16.96 = $84.80\\n\\nSubtotal: $156.77\\nTax: $13.21\\nTotal: $169.98",
  "entities": [
    {"type": "ORGANIZATION", "value": "STAPLES"},
    {"type": "DATE", "value": "March 15, 2024"},
    {"type": "MONEY", "value": "$156.77"},
    {"type": "MONEY", "value": "$13.21"},
    {"type": "MONEY", "value": "$169.98"}
  ]
}
</examples>

${additionalContext ? `<additional-context>${additionalContext}</additional-context>` : ''}

<final-instructions>
- Analyze the image thoroughly before responding
- Ensure all extracted information is directly visible in the image
- Use appropriate confidence scores based on text clarity and extraction certainty
- If no meaningful content can be extracted, return empty strings and arrays with confidence: 0.0
- Respond ONLY with the JSON object, no additional text or formatting
</final-instructions>`;
  }

  private createCorrelationId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
  }

  private handleExtractionError(error: unknown, correlationId: string): never {
    this.logger.debug(`[${correlationId}] Extraction failed`);

    if (error instanceof OcrBusinessEntityAttachmentExtractionError) {
      this.logger.error(`[${correlationId}] ${error.message}`, { ...error.context });
      throw error;
    }

    if (error instanceof ValidationError) {
      this.logger.error(`[${correlationId}] ${error.message}`);
      throw error;
    }

    const message = error instanceof Error ? error.message : String(error);
    const wrapped = new OcrBusinessEntityAttachmentExtractionError(`Failed to extract attachment image: ${message}`, { correlationId });
    this.logger.error(`[${correlationId}] ${wrapped.message}`, { originalError: error });
    throw wrapped;
  }
}
