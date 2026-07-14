import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { envNumber } from '../../../config/env.config.js';
import { AiOcrGeneralImageParserAgent } from '../../../ai-agents/ocr/ai-ocr-general-image-parser.agent.js';
import { GcpStorageService } from '../../gcp-storage.service.js';
import { NativeInboxMessageImageAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageVideoAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageAudioAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageFileAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageLocationAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageContactAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageStickerAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { ImageOcrResult } from '../../../schemas/common.schema.js';
import { ObjectId } from 'mongodb';
import { VoiceInboxDoc } from '../../../collections/omnichannel.collections.js';
import { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';

/**
 * Union type for all attachment types
 */
export type NativeInboxMessageAttachment =
  | NativeInboxMessageImageAttachmentDoc
  | NativeInboxMessageVideoAttachmentDoc
  | NativeInboxMessageAudioAttachmentDoc
  | NativeInboxMessageFileAttachmentDoc
  | NativeInboxMessageLocationAttachmentDoc
  | NativeInboxMessageContactAttachmentDoc
  | NativeInboxMessageStickerAttachmentDoc;

/**
 * Raw attachment input from any channel
 */
export interface RawAttachment {
  url: string;
  type: string;
  filename?: string;
  mimeType?: string;
  size?: number;
  metadata?: Record<string, unknown>;
}

/**
 * Generic Service for processing channel attachments
 * Handles downloading, validation, metadata extraction, and OCR processing
 * 
 * Channel-agnostic - used by all channels (Facebook, Telegram, etc.)
 */
@injectable()
export class OmnichannelMessageAttachmentsService {
  private readonly logger = getLogger(OmnichannelMessageAttachmentsService.name);
  private readonly maxFileSize: number;
  private readonly allowedMimeTypes: string[];

  constructor(
    private readonly generalImageParser: AiOcrGeneralImageParserAgent,
    private readonly gcpStorageService: GcpStorageService,
  ) {
    this.maxFileSize = envNumber('MAX_ATTACHMENT_SIZE', 25 * 1024 * 1024);
    
    this.allowedMimeTypes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'video/mp4',
      'video/quicktime',
      'audio/mpeg',
      'audio/ogg',
      'audio/wav',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
    ];
  }

  /**
   * Process a single attachment from any channel
   */
  async processAttachment(
    attachment: RawAttachment,
    tenantId: ObjectId,
    llmConfig: LangchainInitModelConfigDoc,
    signal: AbortSignal
  ): Promise<NativeInboxMessageAttachment | null> {
    try {
      this.logger.debug(`Processing attachment: ${attachment.url}, type: ${attachment.type}`);

      if (!attachment.url) {
        this.logger.warn('Attachment URL is missing');
        return null;
      }

      const downloadedFile = await this.downloadAttachment(attachment.url);
      if (!downloadedFile) {
        this.logger.error('Failed to download attachment, returning minimal attachment data');
        // Return minimal attachment data instead of null to ensure attachment is saved
        return this.createMinimalAttachment(attachment);
      }

      // Upload to GCP Storage
      let gcsUrl: string | null = null;
      try {
        gcsUrl = await this.gcpStorageService.uploadFile(
          downloadedFile.buffer,
          downloadedFile.filename,
          downloadedFile.mimeType,
          tenantId
        );
        this.logger.debug(`Attachment uploaded to GCS: ${gcsUrl}`);
      } catch (error) {
        this.logger.error('Failed to upload attachment to GCS, falling back to original URL {*}', { error });
        // Fall through - continue with original URL
      }

      if (downloadedFile.size > this.maxFileSize) {
        this.logger.warn(`Attachment too large: ${downloadedFile.size} bytes (max: ${this.maxFileSize})`);
        // Return minimal attachment data instead of null to ensure attachment is saved
        return this.createMinimalAttachment(attachment, downloadedFile, gcsUrl);
      }

      if (!this.isMimeTypeAllowed(downloadedFile.mimeType)) {
        this.logger.warn(`MIME type not allowed: ${downloadedFile.mimeType}`);
        // Return minimal attachment data instead of null to ensure attachment is saved
        return this.createMinimalAttachment(attachment, downloadedFile, gcsUrl);
      }

      const ocr = await this.extractOcr(
        downloadedFile,
        attachment.type,
        llmConfig,
        signal
      );

      return this.createTypedAttachment(attachment, downloadedFile, ocr, gcsUrl);
    } catch (error) {
      this.logger.error('Error processing attachment, returning minimal attachment data {*}', { error });
      // Return minimal attachment data instead of null to ensure attachment is saved
      return this.createMinimalAttachment(attachment);
    }
  }

  /**
   * Process multiple attachments from any channel
   */
  async processAttachments(
    attachments: RawAttachment[],
    tenantId: ObjectId,
    llmConfig: LangchainInitModelConfigDoc,
    signal: AbortSignal
  ): Promise<NativeInboxMessageAttachment[]> {
    const processed: NativeInboxMessageAttachment[] = [];

    for (const attachment of attachments) {
      const result = await this.processAttachment(attachment, tenantId, llmConfig, signal);
      if (result) {
        processed.push(result);
      }
    }

    return processed;
  }


  /**
   * Check if attachment is an image type
   */
  isImageType(mimeType?: string): boolean {
    return mimeType?.startsWith('image/') ?? false;
  }

  /**
   * Check if attachment is a video type
   */
  isVideoType(mimeType?: string): boolean {
    return mimeType?.startsWith('video/') ?? false;
  }

  /**
   * Check if attachment is an audio type
   */
  isAudioType(mimeType?: string): boolean {
    return mimeType?.startsWith('audio/') ?? false;
  }

  /**
   * Check if attachment is a location type
   */
  isLocationType(type?: string): boolean {
    return type?.toLowerCase() === 'location';
  }

  /**
   * Check if attachment is a contact type
   */
  isContactType(type?: string): boolean {
    return type?.toLowerCase() === 'contact';
  }

  /**
   * Check if attachment is a sticker type
   */
  isStickerType(type?: string): boolean {
    return type?.toLowerCase() === 'sticker';
  }

  /**
   * Create minimal attachment based on type
   */
  private createMinimalAttachment(
    attachment: RawAttachment,
    downloadedFile?: { mimeType: string; filename: string; size: number },
    gcsUrl?: string | null
  ): NativeInboxMessageAttachment {
    const mimeType = downloadedFile?.mimeType || attachment.mimeType || 'application/octet-stream';
    const filename = downloadedFile?.filename || attachment.filename;
    const size = downloadedFile?.size || attachment.size;
    const url = attachment.url; // Keep original URL
    const gcsUrlValue = gcsUrl || undefined; // Set GCS URL only if available

    if (this.isLocationType(attachment.type)) {
      return {
        url,
        gcsUrl: gcsUrlValue,
        mimeType,
        latitude: (attachment.metadata?.latitude as number) || 0,
        longitude: (attachment.metadata?.longitude as number) || 0,
        address: attachment.metadata?.address as string,
        title: attachment.metadata?.title as string,
      } as NativeInboxMessageLocationAttachmentDoc;
    }

    if (this.isContactType(attachment.type)) {
      return {
        url,
        gcsUrl: gcsUrlValue,
        mimeType,
        phoneNumber: (attachment.metadata?.phoneNumber as string) || '',
        firstName: (attachment.metadata?.firstName as string) || '',
        lastName: attachment.metadata?.lastName as string,
        vcard: attachment.metadata?.vcard as string,
      } as NativeInboxMessageContactAttachmentDoc;
    }

    if (this.isStickerType(attachment.type)) {
      return {
        url,
        gcsUrl: gcsUrlValue,
        mimeType,
        filename,
        size,
        width: attachment.metadata?.width as number,
        height: attachment.metadata?.height as number,
        isAnimated: attachment.metadata?.isAnimated as boolean,
        isVideo: attachment.metadata?.isVideo as boolean,
      } as NativeInboxMessageStickerAttachmentDoc;
    }

    if (this.isVideoType(mimeType)) {
      return {
        url,
        gcsUrl: gcsUrlValue,
        mimeType,
        filename,
        size,
        thumbnailUrl: attachment.metadata?.thumbnailUrl as string,
        duration: attachment.metadata?.duration as number,
        width: attachment.metadata?.width as number,
        height: attachment.metadata?.height as number,
      } as NativeInboxMessageVideoAttachmentDoc;
    }

    if (this.isAudioType(mimeType)) {
      return {
        url,
        gcsUrl: gcsUrlValue,
        mimeType,
        filename,
        size,
        duration: attachment.metadata?.duration as number,
        performer: attachment.metadata?.performer as string,
        title: attachment.metadata?.title as string,
      } as NativeInboxMessageAudioAttachmentDoc;
    }

    if (this.isImageType(mimeType)) {
      return {
        url,
        gcsUrl: gcsUrlValue,
        mimeType,
        filename,
        size,
        thumbnailUrl: attachment.metadata?.thumbnailUrl as string,
      } as NativeInboxMessageImageAttachmentDoc;
    }

    // Default to file attachment
    return {
      url,
      gcsUrl: gcsUrlValue,
      mimeType,
      filename,
      size,
      thumbnailUrl: attachment.metadata?.thumbnailUrl as string,
    } as NativeInboxMessageFileAttachmentDoc;
  }

  /**
   * Create typed attachment based on type
   */
  private createTypedAttachment(
    attachment: RawAttachment,
    downloadedFile: { buffer: Buffer; mimeType: string; filename: string; size: number },
    ocr: ImageOcrResult | null,
    gcsUrl?: string | null
  ): NativeInboxMessageAttachment {
    const url = attachment.url; // Keep original URL
    const gcsUrlValue = gcsUrl || undefined; // Set GCS URL only if available
    
    if (this.isLocationType(attachment.type)) {
      return {
        url,
        gcsUrl: gcsUrlValue,
        mimeType: downloadedFile.mimeType,
        latitude: (attachment.metadata?.latitude as number) || 0,
        longitude: (attachment.metadata?.longitude as number) || 0,
        address: attachment.metadata?.address as string,
        title: attachment.metadata?.title as string,
      } as NativeInboxMessageLocationAttachmentDoc;
    }

    if (this.isContactType(attachment.type)) {
      return {
        url,
        gcsUrl: gcsUrlValue,
        mimeType: downloadedFile.mimeType,
        phoneNumber: (attachment.metadata?.phoneNumber as string) || '',
        firstName: (attachment.metadata?.firstName as string) || '',
        lastName: attachment.metadata?.lastName as string,
        vcard: attachment.metadata?.vcard as string,
      } as NativeInboxMessageContactAttachmentDoc;
    }

    if (this.isStickerType(attachment.type)) {
      return {
        url,
        gcsUrl: gcsUrlValue,
        mimeType: downloadedFile.mimeType,
        filename: downloadedFile.filename,
        size: downloadedFile.size,
        width: attachment.metadata?.width as number,
        height: attachment.metadata?.height as number,
        isAnimated: attachment.metadata?.isAnimated as boolean,
        isVideo: attachment.metadata?.isVideo as boolean,
      } as NativeInboxMessageStickerAttachmentDoc;
    }

    if (this.isVideoType(downloadedFile.mimeType)) {
      return {
        url,
        gcsUrl: gcsUrlValue,
        mimeType: downloadedFile.mimeType,
        filename: downloadedFile.filename,
        size: downloadedFile.size,
        thumbnailUrl: attachment.metadata?.thumbnailUrl as string,
        duration: attachment.metadata?.duration as number,
        width: attachment.metadata?.width as number,
        height: attachment.metadata?.height as number,
      } as NativeInboxMessageVideoAttachmentDoc;
    }

    if (this.isAudioType(downloadedFile.mimeType)) {
      return {
        url,
        gcsUrl: gcsUrlValue,
        mimeType: downloadedFile.mimeType,
        filename: downloadedFile.filename,
        size: downloadedFile.size,
        duration: attachment.metadata?.duration as number,
        performer: attachment.metadata?.performer as string,
        title: attachment.metadata?.title as string,
      } as NativeInboxMessageAudioAttachmentDoc;
    }

    if (this.isImageType(downloadedFile.mimeType)) {
      return {
        url,
        gcsUrl: gcsUrlValue,
        mimeType: downloadedFile.mimeType,
        filename: downloadedFile.filename,
        size: downloadedFile.size,
        thumbnailUrl: attachment.metadata?.thumbnailUrl as string,
        ocr: ocr || undefined,
      } as NativeInboxMessageImageAttachmentDoc;
    }

    // Default to file attachment
    return {
      url,
      gcsUrl: gcsUrlValue,
      mimeType: downloadedFile.mimeType,
      filename: downloadedFile.filename,
      size: downloadedFile.size,
      thumbnailUrl: attachment.metadata?.thumbnailUrl as string,
    } as NativeInboxMessageFileAttachmentDoc;
  }

  private async downloadAttachment(url: string): Promise<{
    buffer: Buffer;
    mimeType: string;
    filename: string;
    size: number;
  } | null> {
    try {
      const response = await fetch(url, { method: 'GET', redirect: 'follow' });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const contentType = response.headers.get('content-type') || 'application/octet-stream';
      const filename = this.extractFilename(url, response.headers.get('content-disposition'));

      // If content-type is application/octet-stream, try to infer from filename
      let mimeType = contentType.split(';')[0].trim();
      if (mimeType === 'application/octet-stream' && filename) {
        mimeType = this.inferMimeTypeFromFilename(filename);
      }

      return {
        buffer,
        mimeType,
        filename,
        size: buffer.length,
      };
    } catch (error) {
      this.logger.error('Error downloading attachment {*}', { error });
      return null;
    }
  }

  /**
   * Infer MIME type from filename extension
   */
  private inferMimeTypeFromFilename(filename: string): string {
    const ext = filename.split('.').pop()?.toLowerCase();
    const mimeMap: Record<string, string> = {
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'webp': 'image/webp',
      'mp4': 'video/mp4',
      'mov': 'video/quicktime',
      'avi': 'video/x-msvideo',
      'mp3': 'audio/mpeg',
      'ogg': 'audio/ogg',
      'wav': 'audio/wav',
      'pdf': 'application/pdf',
      'doc': 'application/msword',
      'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'xls': 'application/vnd.ms-excel',
      'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'ppt': 'application/vnd.ms-powerpoint',
      'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'txt': 'text/plain',
      'csv': 'text/csv',
      'json': 'application/json',
      'xml': 'application/xml',
    };
    return mimeMap[ext || ''] || 'application/octet-stream';
  }

  private extractFilename(url: string, contentDisposition: string | null): string {
    if (contentDisposition) {
      const match = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
      if (match) {
        return match[1].replace(/['"]/g, '');
      }
    }

    const pathname = new URL(url).pathname;
    return pathname.substring(pathname.lastIndexOf('/') + 1) || 'attachment';
  }

  private isMimeTypeAllowed(mimeType: string): boolean {
    if (mimeType.startsWith('image/') || mimeType.startsWith('video/') || mimeType.startsWith('audio/')) {
      return true;
    }
    return this.allowedMimeTypes.includes(mimeType);
  }

  private async extractOcr(
    file: { buffer: Buffer; mimeType: string },
    attachmentType: string,
    llmConfig: LangchainInitModelConfigDoc,
    signal: AbortSignal
  ): Promise<ImageOcrResult | null> {
    const type = attachmentType.toLowerCase();

    if (type === 'image' || this.isImageType(file.mimeType)) {
      // Always attempt OCR for images, regardless of AI status
      try {
        const base64Image = file.buffer.toString('base64');
        const ocrResult = await this.generalImageParser.parseImage(
          base64Image,
          file.mimeType,
          llmConfig,
          ``,
          signal
        );
        
        // Ensure OCR data is properly attached to the attachment
        if (ocrResult) {
          this.logger.debug('OCR extraction successful {*}', {
            documentTypeTags: ocrResult.documentStructure?.documentTypeTags,
            textLength: ocrResult.textContent?.rawText?.length || 0,
            keyInfoCount: ocrResult.keyInformation?.length || 0,
          });
          return ocrResult;
        }
        
        this.logger.warn('OCR returned null result');
        return null;
      } catch (error) {
        // Log the error but still return null to ensure attachment is saved
        const errorMessage = error instanceof Error ? error.message : String(error);
        this.logger.error('OCR processing failed, attachment will be saved without OCR data {*}', {
          error: errorMessage,
          mimeType: file.mimeType,
          fileSize: file.buffer.length,
        });
        // Return null - attachment will still be saved
        return null;
      }
    }

    // Non-image types don't have OCR
    return null;
  }

}

/**
 * Voice inbox public (without secrets)
 */

export type VoiceInboxPublic = Omit<VoiceInboxDoc, 'deletedAt'>;
