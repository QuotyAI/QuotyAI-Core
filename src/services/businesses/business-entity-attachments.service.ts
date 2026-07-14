import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { BusinessEntityAttachmentFileDoc } from '../../collections/businesses.collections.js';
import { GcpStorageService } from '../gcp-storage.service.js';
import { 
  CreateBusinessEntityAttachmentDto, 
  AttachmentImageExtractionRequestDto, 
  ExtractedAttachmentImageDto,
} from '../../schemas/businesses/ocr.schema.js';
import { AiOcrBusinessEntityAttachmentExtractionAgent } from '../../ai-agents/ocr/ai-ocr-business-entity-attachment-extraction.agent.js';
import { LlmConfigService } from '../../services/llm-config.service.js';

import { BusinessStorage } from '../../storage/businesses/business-storage.js';
import { LLMProcessType } from '../../schemas/enums.schema.js';

@injectable()
export class BusinessEntityAttachmentsService {
  private readonly logger = getLogger(BusinessEntityAttachmentsService.name);

  constructor(
    private readonly businessStorage: BusinessStorage,
    private readonly gcpStorageService: GcpStorageService,
    private readonly aiOcrAgent: AiOcrBusinessEntityAttachmentExtractionAgent,
    private readonly llmConfigService: LlmConfigService
  ) {
  }

  private isImageMimeType(mimeType: string): boolean {
    return mimeType.startsWith('image/');
  }

  private async generatePreview(fileBuffer: Buffer, filename: string, mimeType: string, tenantId: ObjectId): Promise<string> {
    if (this.isImageMimeType(mimeType)) {
      return await this.generateImagePreview(fileBuffer, filename, tenantId);
    }
    return await this.generateDefaultPreview(filename, tenantId);
  }

  private async generateImagePreview(fileBuffer: Buffer, filename: string, tenantId: ObjectId): Promise<string> {
    try {
      this.logger.debug(`generateImagePreview: input byteLength=${fileBuffer.byteLength}`);

      const img = new Bun.Image(fileBuffer);
      this.logger.debug('generateImagePreview: Bun.Image created');

      const resizedBuffer = await img
        .resize(200, undefined, { withoutEnlargement: true, fit: 'inside' })
        .jpeg({ quality: 80 })
        .buffer();

      this.logger.debug(`generateImagePreview: resize success, output byteLength=${resizedBuffer.byteLength}`);

      const previewFilename = `preview-${filename}.jpg`;
      return await this.gcpStorageService.uploadFile(resizedBuffer, previewFilename, 'image/jpeg', tenantId);
    } catch (error) {
      const err = error as Error;
      this.logger.error('Failed to generate image preview {*}', { 
        error: err.message, 
        code: (err as { code?: string }).code,
        stack: err.stack,
        filename,
        inputBufferByteLength: fileBuffer.byteLength,
        inputBufferDetached: fileBuffer.buffer.byteLength === 0
      });
      throw error;
    }
  }

  private async generateDefaultPreview(filename: string, tenantId: ObjectId): Promise<string> {
    const svgContent = `<svg width="200" height="200" xmlns="http://www.w3.org/2000/svg"><rect width="200" height="200" fill="#f3f4f6"/><text x="100" y="100" font-family="Arial, sans-serif" font-size="14" fill="#6b7280" text-anchor="middle" dominant-baseline="middle">📄</text></svg>`;
    const previewFilename = `preview-${filename}.svg`;
    return await this.gcpStorageService.uploadFile(Buffer.from(svgContent), previewFilename, 'image/svg+xml', tenantId);
  }

  private async createAttachmentRecord(
    tenantId: ObjectId,
    createDto: CreateBusinessEntityAttachmentDto,
    fileUrl: string,
    previewUrl: string
  ): Promise<BusinessEntityAttachmentFileDoc> {
    const createdAttachment = await this.businessStorage.createAttachment(tenantId, {
      ...createDto,
      fileUrl,
      previewUrl,
    });

    if (!createdAttachment) {
      throw new Error('Failed to create attachment record');
    }

    return createdAttachment;
  }

  private async triggerOcrExtraction(
    tenantId: ObjectId,
    attachment: BusinessEntityAttachmentFileDoc,
    fileBuffer: Buffer
  ): Promise<void> {
    if (this.isImageMimeType(attachment.mimeType)) {
      this.extractAndUpdateAttachmentData(tenantId, attachment._id, attachment.businessEntityId, fileBuffer, attachment.mimeType)
        .catch(error => {
          this.logger.error(`Failed to extract OCR data for attachment ${attachment._id} {*}`, { error });
        });
    }
  }

  private async extractAndUpdateAttachmentData(
    tenantId: ObjectId,
    attachmentId: ObjectId,
    businessEntityId: ObjectId,
    fileBuffer: Buffer,
    mimeType: string
  ): Promise<void> {
    try {
      this.logger.info(`Starting OCR extraction for attachment ${attachmentId}`);

      const llmConfig = await this.llmConfigService.resolve({
        processType: LLMProcessType.MANAGEMENT_AGENT,
        tenantId,
        context: { businessEntityId },
      });
      const imageData = fileBuffer.toString('base64');

      const extractionRequest: AttachmentImageExtractionRequestDto = {
        imageData,
        imageMimeType: mimeType,
        additionalContext: 'Business entity attachment document'
      };

      const extractedData = await this.aiOcrAgent.extractAttachmentImageMetadata(extractionRequest, llmConfig);
      await this.updateAttachmentWithExtractedData(tenantId, attachmentId, extractedData);

      this.logger.info(`Successfully extracted and updated OCR data for attachment ${attachmentId}`);
    } catch (error) {
      this.logger.error(`Failed to extract and update OCR data for attachment ${attachmentId} {*}`, { error });
      throw error;
    }
  }

  async createAttachment(
    tenantId: ObjectId,
    createDto: CreateBusinessEntityAttachmentDto,
    fileBuffer: Buffer
  ): Promise<BusinessEntityAttachmentFileDoc> {
    try {
      this.logger.debug(`createAttachment: entering, filename=${createDto.filename}, mimeType=${createDto.mimeType}, buffer byteLength=${fileBuffer.byteLength}`);

      const fileCopy = Buffer.from(fileBuffer);
      const fileUrl = await this.gcpStorageService.uploadFile(
        fileCopy,
        createDto.filename,
        createDto.mimeType,
        tenantId
      );

      this.logger.debug(`createAttachment: uploadFile done, fileUrl=${fileUrl}, original buffer byteLength=${fileBuffer.byteLength}, backing=${fileBuffer.buffer.byteLength}`);

      const previewUrl = await this.generatePreview(fileBuffer, createDto.filename, createDto.mimeType, tenantId);
      const attachment = await this.createAttachmentRecord(tenantId, createDto, fileUrl, previewUrl);

      await this.triggerOcrExtraction(tenantId, attachment, fileBuffer);

      return attachment;
    } catch (error) {
      const err = error as Error;
      this.logger.error('Failed to create attachment {*}', { 
        error: err.message,
        stack: err.stack,
        filename: createDto.filename,
        mimeType: createDto.mimeType,
        bufferByteLength: fileBuffer?.byteLength,
        bufferDetached: fileBuffer?.buffer?.byteLength === 0
      });
      throw error;
    }
  }

  async updateAttachment(
    tenantId: ObjectId,
    attachmentId: string,
    updateData: Partial<CreateBusinessEntityAttachmentDto>
  ): Promise<BusinessEntityAttachmentFileDoc | null> {
    try {
      return await this.businessStorage.updateAttachment(tenantId, attachmentId, updateData);
    } catch (error) {
      this.logger.error('Failed to update attachment {*}', { error });
      throw error;
    }
  }

  async updateAttachmentWithExtractedData(
    tenantId: ObjectId,
    attachmentId: ObjectId,
    extractedData: ExtractedAttachmentImageDto
  ): Promise<boolean> {
    try {
      return await this.businessStorage.updateAttachmentWithExtractedData(
        tenantId,
        attachmentId,
        extractedData,
      );
    } catch (error) {
      this.logger.error('Failed to update attachment with extracted data {*}', { error });
      throw error;
    }
  }

  async deleteAttachment(
    tenantId: ObjectId,
    attachmentId: string
  ): Promise<boolean> {
    try {
      // Find the attachment first to get the file URLs
      const attachment = await this.businessStorage.findAttachmentById(tenantId, attachmentId);
      if (!attachment) {
        return false;
      }

      // Delete main file from GCP Storage
      await this.gcpStorageService.deleteFile(attachment.fileUrl);

      // Delete preview file from GCP Storage if it exists
      if (attachment.previewUrl) {
        try {
          await this.gcpStorageService.deleteFile(attachment.previewUrl);
        } catch (previewError) {
          this.logger.warn('Failed to delete preview file', previewError as Error);
          // Don't fail the whole operation if preview deletion fails
        }
      }

      // Soft delete from database
      return await this.businessStorage.deleteAttachment(tenantId, attachmentId);
    } catch (error) {
      this.logger.error('Failed to delete attachment {*}', { error });
      throw error;
    }
  }
}
