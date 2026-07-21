import { getLogger, Logger } from '@logtape/logtape';
import { IChatAdapter, AdapterCapabilities } from './chat-adapter.interface.js';
import { ChannelInput } from './channel-inputs.js';
import { BusinessEntityDoc } from '../../../collections/businesses.collections.js';
import { SalesAssistantQuickConfigDoc } from '../../../collections/assistants.collections.js';
import { UnifiedInboxChannelType, SendingMessageMode, MessageDirection, SenderTypeEnum, InternalMessageType, NativeInboxChannelType, LlmMessageRole } from '../../../schemas/enums.schema.js';
import { OmnichannelMessageAttachmentsService } from '../../omnichannel/shared/omnichannel-message-attachments.service.js';
import { IBaseNativeInboxChannelContext, ISkilledAgentRunContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import { BusinessStorage } from '../../../storage/businesses/business-storage.js';
import { BusinessEntityAttachmentsService } from '../../businesses/business-entity-attachments.service.js';
import { ConversationStateService } from '../sales-assistant-conversation-state.service.js';
import { LlmConversationHistoryMessage, UnifiedConversationId } from '../../../schemas/common.schema.js';
import { UnifiedNativeInboxConversationService } from '../../omnichannel/unified-native-inbox-conversation.service.js';
import { ConversationStorage } from '../../../storage/omnichannel/conversation-storage.js';
import { NativeInboxMessageImageAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { ObjectId } from 'mongodb';
import jsonSchemaRefParser from '@apidevtools/json-schema-ref-parser';
import { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';

const DEFAULT_SALES_ASSISTANT_QUICK_CONFIG: SalesAssistantQuickConfigDoc = {};

export abstract class BaseNativeInboxChatAdapter implements IChatAdapter {
  abstract readonly channelType: UnifiedInboxChannelType;
  abstract readonly capabilities: AdapterCapabilities;
  protected readonly logger: Logger;

  constructor(
    protected readonly omnichannelCustomerAttachmentService: OmnichannelMessageAttachmentsService,
    protected readonly businessEntityAttachmentsService: BusinessEntityAttachmentsService,
    protected readonly businessStorage: BusinessStorage,
    protected readonly conversationStateManager: ConversationStateService,
    protected readonly unifiedNativeInboxConversationService: UnifiedNativeInboxConversationService,
    protected readonly conversationStorage: ConversationStorage,
    loggerName: string,
  ) {
    this.logger = getLogger(loggerName);
  }

  abstract getConversationId(input: ChannelInput): UnifiedConversationId;

  abstract getConversationHistory(
    tenantId: ObjectId,
    input: ChannelInput
  ): Promise<LlmConversationHistoryMessage[]>;

  abstract sendResponse(
    conversationId: UnifiedConversationId,
    messages: string[],
    context: ISkilledAgentRunContext
  ): Promise<void>;

  abstract sendAttachment(
    conversationId: UnifiedConversationId,
    attachmentUrl: string,
    mimeType: string,
    context: ISkilledAgentRunContext
  ): Promise<void>;

  abstract buildSkilledAgentRunContext(
    tenantId: ObjectId,
    businessEntity: BusinessEntityDoc,
    environmentName: string,
    input: ChannelInput,
    llmConfig: LangchainInitModelConfigDoc,
    abortSignal: AbortSignal,
  ): Promise<ISkilledAgentRunContext>;

  protected getErrorMessage(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (typeof error === 'string') return error;
    return 'Unknown error';
  }

  protected async createRunContextWithCommonFields(
    tenantId: ObjectId,
    businessEntity: BusinessEntityDoc,
    environmentName: string,
    conversationHistory: LlmConversationHistoryMessage[],
    llmConfig: LangchainInitModelConfigDoc,
    abortSignal: AbortSignal,
    unifiedConversationId: UnifiedConversationId
  ): Promise<Omit<ISkilledAgentRunContext, 'channelContext'>> {
    const conversationState = await this.conversationStateManager.getOrCreateConversationState(
      tenantId,
      unifiedConversationId
    );

    const integrations = await this.businessStorage.findAllIntegrationsByBusinessEntity(
      businessEntity._id
    );

    const envHead = businessEntity.codeBase?.environments[environmentName];
    const salesAssistantQuickConfig = envHead?.salesAssistantQuickConfig ?? DEFAULT_SALES_ASSISTANT_QUICK_CONFIG;

    const context: Omit<ISkilledAgentRunContext, 'channelContext'> = {
      tenantId,
      businessEntity,
      environmentName,
      salesAssistantQuickConfig,
      integrations,
      customerName: undefined,
      conversationState,
      conversationHistory,
      unifiedConversationId: unifiedConversationId,
      toolsLlmConfig: llmConfig,
      abortSignal,
      handoverOccurred: false
    };

    return context;
  }

  /**
   * Get the effective sending message mode with priority logic:
   * 1. Conversation-level AI settings (if exists)
   * 2. Sales assistant level (fallback)
   */
  protected getEffectiveSendingMessageMode(
    context: ISkilledAgentRunContext
  ): SendingMessageMode {
    // Priority 1: Conversation-level AI settings
    const channelContext = context.channelContext;
    const nativeInboxConversationContext = channelContext as IBaseNativeInboxChannelContext;
    if (!!nativeInboxConversationContext?.conversation?.aiReplyAssistantAssignment?.sendingMessageMode) {
      return nativeInboxConversationContext.conversation.aiReplyAssistantAssignment.sendingMessageMode;
    }

    // Priority 2: Sales assistant level (fallback)
    return context.salesAssistantQuickConfig?.sendingMessageMode || SendingMessageMode.SILENT;
  }

  /**
   * Get conversation history from database with OCR processing
   * This is a shared implementation used by all channel adapters
   */
  protected async getConversationHistoryFromDatabase(
    tenantId: ObjectId,
    conversationId: ObjectId,
    currentMessage: string
  ): Promise<LlmConversationHistoryMessage[]> {
    const conversationHistory: LlmConversationHistoryMessage[] = [];

    // Retrieve conversation history from database
    try {
      const dbMessages = await this.conversationStorage.getMessagesByConversation(
        this.channelType as NativeInboxChannelType,
        conversationId,
        tenantId,
        { limit: 50 }
      );

      // Convert database messages to AIMessageFormat
      for (const dbMessage of dbMessages) {
        // Skip internal messages (notes, logs, etc.) from AI context
        if (dbMessage.direction === MessageDirection.INTERNAL) {
          continue;
        }

        // Skip messages that are not visible for AI
        if (dbMessage.visibleForAi === false) {
          continue;
        }

        let role: LlmMessageRole;
        if (dbMessage.direction === MessageDirection.INBOUND) {
          role = LlmMessageRole.User;
        } else if (dbMessage.sender?.type === SenderTypeEnum.AI_CHAT_AGENT) {
          role = LlmMessageRole.Assistant;
        } else {
          // Human agent or other outbound messages
          role = LlmMessageRole.Assistant;
        }

        if (dbMessage.text) {
          conversationHistory.push({
            messageContent: dbMessage.text,
            role,
            createdAt: dbMessage.createdAt,
          });
        }

        // Include attachment descriptions if present
        if (dbMessage.attachedImages && dbMessage.attachedImages.length > 0) {
          for (const att of dbMessage.attachedImages) {
            // Use stored OCR results if available
            if (att.ocr) {
              const ocrRole = dbMessage.direction === MessageDirection.INBOUND
                ? LlmMessageRole.User
                : LlmMessageRole.Assistant;
              
              conversationHistory.push({
                messageContent: `[USER_IMAGE_PARSED] ${JSON.stringify(att.ocr)}`,
                role: ocrRole,
                createdAt: dbMessage.createdAt,
              });
            } else {
              // Fallback to generic attachment description
              const attachmentRole = dbMessage.direction === MessageDirection.INBOUND
                ? LlmMessageRole.User
                : LlmMessageRole.Assistant;
              
              conversationHistory.push({
                messageContent: `[Attachment: ${att.mimeType || 'unknown'}]`,
                role: attachmentRole,
                createdAt: dbMessage.createdAt,
              });
            }
          }
        }
      }

      this.logger.debug(`Retrieved ${conversationHistory.length} messages from database for conversation ${conversationId}`);
    } catch (error) {
      this.logger.warn(`Failed to retrieve conversation history from database: ${this.getErrorMessage(error)}`);
    }

    // Add current message
    conversationHistory.push({
      messageContent: currentMessage,
      role: LlmMessageRole.User,
    });

    return conversationHistory;
  }

  /**
   * Perform OCR on image attachments that don't have OCR data yet
   * This ensures OCR data is available before loading conversation history
   */
  protected async performOcrForMissingImageAttachments(
    tenantId: ObjectId,
    conversationId: ObjectId,
    llmConfig: LangchainInitModelConfigDoc,
    abortSignal: AbortSignal
  ): Promise<void> {
    try {
      // Get recent messages from database to check for missing OCR
      const dbMessages = await this.conversationStorage.getMessagesByConversation(
        this.channelType as NativeInboxChannelType,
        conversationId,
        tenantId,
        { limit: 50 }
      );

      for (const dbMessage of dbMessages) {
        if (!dbMessage.attachedImages || dbMessage.attachedImages.length === 0) {
          continue;
        }

        for (const att of dbMessage.attachedImages) {
          // Skip if already has OCR or is not an image
          if (att.ocr || !att.mimeType?.startsWith('image/')) {
            continue;
          }

          // Perform OCR on-the-fly
          try {
            const processedAttachment = await this.omnichannelCustomerAttachmentService.processAttachment(
              { url: att.url, type: 'image', mimeType: att.mimeType },
              tenantId,
              llmConfig,
              abortSignal
            );

            const processedAttachmentImage = processedAttachment as NativeInboxMessageImageAttachmentDoc;
            if (processedAttachmentImage?.ocr) {
              // Save OCR data back to database
              await this.conversationStorage.updateMessageById(
                this.channelType as NativeInboxChannelType,
                dbMessage._id.toString(),
                tenantId,
                {
                  attachedImages: dbMessage.attachedImages.map(a =>
                    a.url === att.url
                      ? { ...a, ocr: processedAttachmentImage.ocr }
                      : a
                  )
                }
              );

              this.logger.debug(`Performed and saved OCR for attachment in message ${dbMessage._id}`);
            }
          } catch (ocrError) {
            this.logger.warn(`Failed to perform OCR for attachment in message ${dbMessage._id}: ${this.getErrorMessage(ocrError)}`);
          }
        }
      }
    } catch (error) {
      this.logger.warn(`Failed to check for missing OCR attachments: ${this.getErrorMessage(error)}`);
    }
  }

  /**
   * Store a private note for the conversation
   */
  protected async storePrivateNoteInternal(
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    inboxId: string,
    text: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    try {
      await this.unifiedNativeInboxConversationService.storeInternalMessage(
        this.channelType as NativeInboxChannelType,
        new ObjectId(conversationId.value),
        tenantId,
        new ObjectId(inboxId),
        { type: SenderTypeEnum.SYSTEM, id: '' },
        text,
        InternalMessageType.NOTE,
        metadata
      );
      this.logger.debug(`Stored private note for conversation ${conversationId.value}`);
    } catch (error) {
      this.logger.error(`Failed to store private note: ${this.getErrorMessage(error)}`);
    }
  }

  /**
   * Store a system log for the conversation
   */
  protected async storeSystemLogInternal(
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    logMessage: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    const conversation = await this.conversationStorage.getConversationById(new ObjectId(conversationId.value), tenantId);
    if (!conversation) {
      this.logger.warn(`Cannot store system log: conversation ${conversationId.value} not found`);
      return;
    }

    try {
      await this.unifiedNativeInboxConversationService.storeInternalMessage(
        this.channelType as NativeInboxChannelType,
        new ObjectId(conversationId.value),
        tenantId,
        conversation.inboxId,
        { type: SenderTypeEnum.SYSTEM, id: '' },
        logMessage,
        InternalMessageType.LOG,
        metadata
      );
      this.logger.debug(`Stored system log for conversation ${conversationId.value}: ${logMessage}`);
    } catch (error) {
      this.logger.error(`Failed to store system log: ${this.getErrorMessage(error)}`);
    }
  }

  /**
   * Store a handover event for the conversation
   */
  protected async storeHandoverEventInternal(
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    isHandedOver: boolean,
    handedOverBy?: string,
    reason?: string
  ): Promise<void> {
    const conversation = await this.conversationStorage.getConversationById(new ObjectId(conversationId.value), tenantId);
    if (!conversation) {
      this.logger.warn(`Cannot store handover event: conversation ${conversationId.value} not found`);
      return;
    }

    try {
      const eventText = isHandedOver
        ? `Conversation handed over to human agent${handedOverBy ? ` by ${handedOverBy}` : ''}${reason ? `. Reason: ${reason}` : ''}`
        : `Conversation handed back to AI assistant${handedOverBy ? ` by ${handedOverBy}` : ''}`;

      await this.unifiedNativeInboxConversationService.storeInternalMessage(
        this.channelType as NativeInboxChannelType,
        new ObjectId(conversationId.value),
        tenantId,
        conversation.inboxId,
        { type: SenderTypeEnum.SYSTEM, id: '' },
        eventText,
        InternalMessageType.HANDOVER,
        {
          isHandedOver,
          handedOverBy,
          reason,
          timestamp: new Date().toISOString(),
          type: 'handover',
        }
      );
      this.logger.info(`Stored handover event for conversation ${conversationId.value}: ${isHandedOver ? 'handed over' : 'handed back'}`);
    } catch (error) {
      this.logger.error(`Failed to store handover event: ${this.getErrorMessage(error)}`);
    }
  }

  /**
   * Store a status change event for a message
   */
  protected async storeStatusChangeEventInternal(
    conversationId: string,
    tenantId: ObjectId,
    inboxId: string,
    messageExternalId: string,
    oldStatus: string,
    newStatus: string,
    timestamp?: Date
  ): Promise<void> {
    try {
      await this.unifiedNativeInboxConversationService.storeInternalMessage(
        this.channelType as NativeInboxChannelType,
        new ObjectId(conversationId),
        tenantId,
        new ObjectId(inboxId),
        { type: SenderTypeEnum.SYSTEM, id: '' },
        `Message ${messageExternalId} status changed from ${oldStatus} to ${newStatus}`,
        InternalMessageType.STATUS_CHANGE,
        {
          messageExternalId,
          oldStatus,
          newStatus,
          timestamp: timestamp?.toISOString() || new Date().toISOString(),
          type: 'status_change',
        }
      );
      this.logger.debug(`Stored status change for message ${messageExternalId}: ${oldStatus} -> ${newStatus}`);
    } catch (error) {
      this.logger.error(`Failed to store status change: ${this.getErrorMessage(error)}`);
    }
  }
}
