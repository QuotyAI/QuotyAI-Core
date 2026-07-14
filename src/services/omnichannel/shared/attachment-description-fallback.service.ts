import { getLogger } from '@logtape/logtape';
import { NativeInboxMessageImageAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageVideoAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageAudioAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageFileAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageLocationAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageContactAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageStickerAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxMessageAttachment } from './omnichannel-message-attachments.service.js';

/**
 * Service for generating fallback text descriptions for attachments
 * Used when a message has no text content but contains attachments
 * 
 * Provides an advanced fallback hierarchy for each attachment type:
 * - Images: OCR summary → OCR contextForLlm → OCR rawText → filename → generic
 * - Video: Duration → generic
 * - Audio: Title/Performer → Duration → generic
 * - Location: Address → Title → Coordinates → generic
 * - Contact: Name + Phone → Name → Phone → generic
 * - Sticker: Generic
 * - File: Filename → generic
 */
export class AttachmentDescriptionFallbackService {
  private readonly logger = getLogger(AttachmentDescriptionFallbackService.name);

  /**
   * Generate fallback text for a list of attachments
   * Returns empty string if no attachments or all have no description
   */
  generateFallbackText(attachments?: NativeInboxMessageAttachment[]): string {
    if (!attachments || attachments.length === 0) {
      return '';
    }

    const descriptions = attachments
      .map(att => this.generateSingleAttachmentDescription(att))
      .filter(desc => desc !== '');

    if (descriptions.length === 0) {
      return '';
    }

    if (descriptions.length === 1) {
      return descriptions[0];
    }

    // Multiple attachments
    if (descriptions.length <= 3) {
      return descriptions.join(', ');
    }

    // Many attachments - summarize
    return `${descriptions.length} attachments: ${descriptions.slice(0, 2).join(', ')}...`;
  }

  /**
   * Generate description for a single attachment
   */
  private generateSingleAttachmentDescription(
    attachment: NativeInboxMessageAttachment
  ): string {
    // Image with OCR
    if (this.isImageAttachment(attachment)) {
      return this.generateImageDescription(attachment);
    }

    // Video
    if (this.isVideoAttachment(attachment)) {
      return this.generateVideoDescription(attachment);
    }

    // Audio
    if (this.isAudioAttachment(attachment)) {
      return this.generateAudioDescription(attachment);
    }

    // Location
    if (this.isLocationAttachment(attachment)) {
      return this.generateLocationDescription(attachment);
    }

    // Contact
    if (this.isContactAttachment(attachment)) {
      return this.generateContactDescription(attachment);
    }

    // Sticker
    if (this.isStickerAttachment(attachment)) {
      return this.generateStickerDescription(attachment);
    }

    // File (default)
    if (this.isFileAttachment(attachment)) {
      return this.generateFileDescription(attachment);
    }

    return '';
  }

  /**
   * Generate image description with OCR fallback hierarchy
   * Priority: OCR summary → OCR contextForLlm → OCR rawText → filename → generic
   */
  private generateImageDescription(
    attachment: NativeInboxMessageImageAttachmentDoc
  ): string {
    // Priority 1: OCR summary
    if (attachment.ocr?.summary) {
      return `📷 ${attachment.ocr.summary}`;
    }

    // Priority 2: OCR contextForLlm
    if (attachment.ocr?.contextForLlm) {
      return `📷 ${attachment.ocr.contextForLlm}`;
    }

    // Priority 3: OCR raw text (truncated)
    if (attachment.ocr?.textContent?.rawText) {
      const rawText = attachment.ocr.textContent.rawText;
      const truncated = rawText.length > 100 
        ? rawText.substring(0, 100) + '...' 
        : rawText;
      return `📷 ${truncated}`;
    }

    // Priority 4: Filename
    if (attachment.filename) {
      return `📷 ${attachment.filename}`;
    }

    // Fallback: Generic image
    return '📷 Image';
  }

  /**
   * Generate video description
   */
  private generateVideoDescription(
    attachment: NativeInboxMessageVideoAttachmentDoc
  ): string {
    if (attachment.duration) {
      const duration = this.formatDuration(attachment.duration);
      return `🎥 Video (${duration})`;
    }
    return '🎥 Video';
  }

  /**
   * Generate audio description
   */
  private generateAudioDescription(
    attachment: NativeInboxMessageAudioAttachmentDoc
  ): string {
    // Priority: Title and performer
    if (attachment.title && attachment.performer) {
      return `🎵 ${attachment.title} - ${attachment.performer}`;
    }

    // Title only
    if (attachment.title) {
      return `🎵 ${attachment.title}`;
    }

    // Performer only
    if (attachment.performer) {
      return `🎵 ${attachment.performer}`;
    }

    // Duration
    if (attachment.duration) {
      const duration = this.formatDuration(attachment.duration);
      return `🎵 Audio (${duration})`;
    }

    return '🎵 Audio';
  }

  /**
   * Generate location description
   */
  private generateLocationDescription(
    attachment: NativeInboxMessageLocationAttachmentDoc
  ): string {
    if (attachment.address) {
      return `📍 ${attachment.address}`;
    }

    if (attachment.title) {
      return `📍 ${attachment.title}`;
    }

    if (attachment.latitude && attachment.longitude) {
      return `📍 ${attachment.latitude.toFixed(6)}, ${attachment.longitude.toFixed(6)}`;
    }

    return '📍 Location';
  }

  /**
   * Generate contact description
   */
  private generateContactDescription(
    attachment: NativeInboxMessageContactAttachmentDoc
  ): string {
    const name = [attachment.firstName, attachment.lastName]
      .filter(Boolean)
      .join(' ');

    if (name && attachment.phoneNumber) {
      return `👤 ${name}: ${attachment.phoneNumber}`;
    }

    if (name) {
      return `👤 ${name}`;
    }

    if (attachment.phoneNumber) {
      return `👤 ${attachment.phoneNumber}`;
    }

    return '👤 Contact';
  }

  /**
   * Generate sticker description
   */
  private generateStickerDescription(
    _attachment: NativeInboxMessageStickerAttachmentDoc
  ): string {
    return 'Sticker';
  }

  /**
   * Generate file description
   */
  private generateFileDescription(
    attachment: NativeInboxMessageFileAttachmentDoc
  ): string {
    if (attachment.filename) {
      return `📄 ${attachment.filename}`;
    }
    return '📄 File';
  }

  /**
   * Format duration in seconds to human-readable string
   */
  private formatDuration(seconds: number): string {
    if (seconds < 60) {
      return `${Math.round(seconds)}s`;
    }
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.round(seconds % 60);
    if (remainingSeconds === 0) {
      return `${minutes}m`;
    }
    return `${minutes}m ${remainingSeconds}s`;
  }

  // Type guard methods
  private isImageAttachment(
    attachment: NativeInboxMessageAttachment
  ): attachment is NativeInboxMessageImageAttachmentDoc {
    return 'ocr' in attachment || 
           attachment.mimeType?.startsWith('image/') === true;
  }

  private isVideoAttachment(
    attachment: NativeInboxMessageAttachment
  ): attachment is NativeInboxMessageVideoAttachmentDoc {
    return 'duration' in attachment && 
           'width' in attachment && 
           attachment.mimeType?.startsWith('video/') === true;
  }

  private isAudioAttachment(
    attachment: NativeInboxMessageAttachment
  ): attachment is NativeInboxMessageAudioAttachmentDoc {
    return 'duration' in attachment && 
           ('performer' in attachment || 'title' in attachment) &&
           attachment.mimeType?.startsWith('audio/') === true;
  }

  private isLocationAttachment(
    attachment: NativeInboxMessageAttachment
  ): attachment is NativeInboxMessageLocationAttachmentDoc {
    return 'latitude' in attachment && 'longitude' in attachment;
  }

  private isContactAttachment(
    attachment: NativeInboxMessageAttachment
  ): attachment is NativeInboxMessageContactAttachmentDoc {
    return 'phoneNumber' in attachment;
  }

  private isStickerAttachment(
    attachment: NativeInboxMessageAttachment
  ): attachment is NativeInboxMessageStickerAttachmentDoc {
    return 'isAnimated' in attachment || 'isVideo' in attachment;
  }

  private isFileAttachment(
    attachment: NativeInboxMessageAttachment
  ): attachment is NativeInboxMessageFileAttachmentDoc {
    return !this.isImageAttachment(attachment) &&
           !this.isVideoAttachment(attachment) &&
           !this.isAudioAttachment(attachment) &&
           !this.isLocationAttachment(attachment) &&
           !this.isContactAttachment(attachment) &&
           !this.isStickerAttachment(attachment);
  }
}
