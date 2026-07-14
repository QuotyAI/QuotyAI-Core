import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ExternalChatwootInboxBridge } from '../../../schemas/omnichannel/chatwoot.schema.js';
import { createANewMessageInAConversation, listAllMessages, Message, toggleStatusOfAConversation } from '../../../chatwoot/client/index.js';
import { BusinessEntityAttachmentsService } from '../../businesses/business-entity-attachments.service.js';
import { BusinessStorage } from '../../../storage/businesses/business-storage.js';
import { GcpStorageService } from '../../gcp-storage.service.js';
import { CHATWOOT_PRIVATE_NOTE_FORMATS } from '../../../utils/chatwoot-ai-private-note-mapping.util.js';
import { ChatwootPrivateNoteCategory, LlmMessageRole } from "../../../schemas/enums.schema.js";
import { ObjectId } from 'mongodb';
import { LlmConversationHistoryMessage } from '../../../schemas/common.schema.js';

@injectable()
export class ChatwootMessageService {
  private readonly logger = getLogger(ChatwootMessageService.name);

  /** 
   * Maximum number of messages to fetch per page from Chatwoot API.
   * Chatwoot returns 20 messages per page by default, so fewer than 20 
   * indicates we've reached the end of the conversation history.
   */
  private static readonly CHATWOOT_PAGE_SIZE = 20;

  constructor(
    private readonly attachmentsService: BusinessEntityAttachmentsService,
    private readonly businessStorage: BusinessStorage,
    private readonly gcpStorageService: GcpStorageService
  ) { }

  /**
   * Retrieves the original message that a reply is referencing
   * @param chatwootInboxBridge The chatwoot bot configuration
   * @param conversationId The conversation ID
   * @param messageId The message ID being replied to
   * @returns The original message object or null if not found
   */
  async getOriginalMessage(
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number,
    messageId: number
  ): Promise<Message | null> {
    try {
      this.logger.info(`Retrieving original message ${messageId} from conversation ${conversationId}`);

      // Get all messages in the conversation and find the specific one
      const allMessagesResponse = await listAllMessages({
        path: {
          account_id: chatwootInboxBridge.chatwootAccountId!,
          conversation_id: conversationId
        },
        headers: {
          'api_access_token': chatwootInboxBridge.chatwootAgentBotAccessToken!
        }
      });

      if (allMessagesResponse.data?.payload) {
        const targetMessage = allMessagesResponse.data.payload.find(msg => msg.id === messageId);
        if (targetMessage) {
          this.logger.info(`Found original message: ${targetMessage.content?.substring(0, 100)}...`);
          return targetMessage;
        }
      }

      this.logger.warn(`Original message ${messageId} not found in conversation ${conversationId}`);
      return null;

    } catch (error) {
      this.logger.error('Failed to retrieve original message {*}', { messageId, error: this.getErrorMessage(error) });
      return null;
    }
  }

  /**
   * Sends a message to a Chatwoot conversation
   */
  async sendMessage(
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number | undefined,
    message: string
  ): Promise<void> {
    this.validateChatwootInboxBridgeConfiguration(chatwootInboxBridge);

    try {
      await createANewMessageInAConversation({
        baseUrl: chatwootInboxBridge.chatwootHost,
        headers: {
          'api_access_token': chatwootInboxBridge.chatwootAgentBotAccessToken,
          'Content-Type': 'application/json'
        },
        body: {
          content: message,
          message_type: 'outgoing',
          private: false
        },
        path: {
          account_id: chatwootInboxBridge.chatwootAccountId!,
          conversation_id: conversationId!
        }
      });

      this.logger.info(`Sent message to Chatwoot conversation ${conversationId}`);
    } catch (error) {
      this.logger.error('Failed to send message to Chatwoot {*}', { error: this.getErrorMessage(error) });
      throw error;
    }
  }

  /**
   * Sends a reply message to a Chatwoot conversation
   */
  async sendReplyMessage(
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number,
    message: string,
    replyToMessageId: number
  ): Promise<void> {
    this.validateChatwootInboxBridgeConfiguration(chatwootInboxBridge);

    try {
      await createANewMessageInAConversation({
        baseUrl: chatwootInboxBridge.chatwootHost,
        headers: {
          'api_access_token': chatwootInboxBridge.chatwootAgentBotAccessToken,
          'Content-Type': 'application/json'
        },
        body: {
          content: message,
          message_type: 'outgoing',
          private: false,
          content_attributes: {
            in_reply_to: replyToMessageId
          }
        },
        path: {
          account_id: chatwootInboxBridge.chatwootAccountId!,
          conversation_id: conversationId
        }
      });

      this.logger.info(`Sent reply message to Chatwoot conversation ${conversationId}, replying to message ${replyToMessageId}`);
    } catch (error) {
      this.logger.error('Failed to send reply message to Chatwoot {*}', { error: this.getErrorMessage(error) });
      throw error;
    }
  }

  /**
   * Sends a private note to a Chatwoot conversation with categorization
   */
  async sendPrivateNote(
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number,
    message: string,
    category: ChatwootPrivateNoteCategory = ChatwootPrivateNoteCategory.SYSTEM,
    metadata?: Record<string, any>
  ): Promise<void> {
    this.validateChatwootInboxBridgeConfiguration(chatwootInboxBridge);

    try {
      const formattedMessage = this.formatPrivateNote(message, category, metadata);

      await createANewMessageInAConversation({
        baseUrl: chatwootInboxBridge.chatwootHost,
        headers: {
          'api_access_token': chatwootInboxBridge.chatwootAgentBotAccessToken,
          'Content-Type': 'application/json'
        },
        body: {
          content: formattedMessage,
          message_type: 'outgoing',
          private: true
        },
        path: {
          account_id: chatwootInboxBridge.chatwootAccountId!,
          conversation_id: conversationId
        }
      });

      this.logger.info(`Sent private note (${category}) to Chatwoot conversation ${conversationId}`);
    } catch (error) {
      this.logger.error('Failed to send private note to Chatwoot {*}', { error: this.getErrorMessage(error) });
      throw error;
    }
  }

  /**
   * Formats a private note with category prefix and proper formatting
   */
  private formatPrivateNote(content: string, category: ChatwootPrivateNoteCategory, metadata?: Record<string, any>): string {
    const format = CHATWOOT_PRIVATE_NOTE_FORMATS[category];
    if (!format) {
      throw new Error(`Unknown private note category: ${category}`);
    }
    return format.formatContent(content, metadata);
  }

  /**
   * Parses any private note to extract category and content
   */
  parsePrivateNote(content: string): { category: ChatwootPrivateNoteCategory | null; content: string } {
    if (!content) {
      return { category: null, content: '' };
    }

    for (const [categoryKey, format] of Object.entries(CHATWOOT_PRIVATE_NOTE_FORMATS)) {
      if (content.startsWith(format.prefix)) {
        const category = categoryKey as ChatwootPrivateNoteCategory;
        const rawContent = content.substring(format.prefix.length).trim();
        return { category, content: rawContent };
      }
    }

    // If no category prefix found, assume it's a legacy system note
    return { category: ChatwootPrivateNoteCategory.SYSTEM, content };
  }

  /**
   * Retrieves the full conversation history from Chatwoot with pagination support
   * Returns raw Chatwoot message objects
   */
  async getConversationHistory(
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number
  ): Promise<Message[]> {
    this.validateChatwootInboxBridgeConfiguration(chatwootInboxBridge);

    this.logger.debug(`Retrieving conversation history for conversation ${conversationId}, account ID ${chatwootInboxBridge.chatwootAccountId}, user admin token ${chatwootInboxBridge.chatwootUserAdminToken?.substring(0, 4)}...`);

    const allMessages: Message[] = [];
    let before: number | undefined;

    while (true) {
      const response = await listAllMessages({
        baseUrl: chatwootInboxBridge.chatwootHost,
        headers: {
          'api_access_token': chatwootInboxBridge.chatwootUserAdminToken,
          'Content-Type': 'application/json'
        },
        path: {
          account_id: chatwootInboxBridge.chatwootAccountId!,
          conversation_id: conversationId
        },
        ...(before ? { query: { before: before.toString() } } : {})
      } as any);

      if (response.data?.payload && response.data.payload.length > 0) {
        // Add messages to the beginning of the array (older messages)
        allMessages.unshift(...response.data.payload);

        // Check if we got fewer than page size messages, indicating we've reached the end
        if (response.data.payload.length < ChatwootMessageService.CHATWOOT_PAGE_SIZE) {
          break;
        }

        // Find the message with the minimum ID (earliest message)
        const earliestMessage = response.data.payload.filter(i => i.id).reduce((min, current) =>
          current.id! < min.id! ? current : min
        );
        if (earliestMessage.id) {
          before = earliestMessage.id;
        } else {
          break;
        }
      } else {
        break;
      }
    }

    // Sort all messages by created_at in ascending order
    allMessages.sort((a, b) => (a.created_at || 0) - (b.created_at || 0));

    this.logger.info(`Retrieved ${allMessages.length} messages for conversation ${conversationId}`);
    return allMessages;
  }

  /**
   * Retrieves conversation history formatted for AI processing
   * Maps Chatwoot messages to simplified format with roles
   */
  async getConversationHistoryForAI(
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number
  ): Promise<LlmConversationHistoryMessage[]> {
    const rawMessages = await this.getConversationHistory(chatwootInboxBridge, conversationId);
    const result: LlmConversationHistoryMessage[] = [];

    for (const msg of rawMessages) {
      const aiMessage = this.convertToAIMessageFormat(msg);
      if (aiMessage) {
        result.push(aiMessage);
      }
    }

    return result;
  }

  /**
   * Convert a single Chatwoot message to AI message format
   * Returns null if message should be skipped
   */
  private convertToAIMessageFormat(msg: Message): LlmConversationHistoryMessage | null {
    // Skip messages without content
    if (!msg.content) {
      return null;
    }

    if (msg.private) {
      return this.processPrivateNote(msg);
    }

    return this.processRegularMessage(msg);
  }

  /**
   * Process a private note message
   */
  private processPrivateNote(msg: Message): LlmConversationHistoryMessage | null {
    const parsedNote = this.parsePrivateNote(msg.content || '');

    if (parsedNote.category === ChatwootPrivateNoteCategory.USER_OCR_ATTACHMENT) {
      return {
        messageContent: `[USER_ATTACHMENT] ${parsedNote.content}`,
        role: LlmMessageRole.User,
        createdAt: msg.created_at ? new Date(msg.created_at) : undefined
      };
    }

    // Skip AI silent responses and other system notes
    return null;
  }

  /**
   * Process a regular (non-private) message
   */
  private processRegularMessage(msg: Message): LlmConversationHistoryMessage | null {
    const role = this.determineMessageRole(msg);
    const messageContent = this.formatMessageContent(msg);

    // Skip empty messages
    if (!messageContent.trim()) {
      return null;
    }

    return {
      messageContent: messageContent.trim(),
      role,
      createdAt: msg.created_at ? new Date(msg.created_at) : undefined
    };
  }

  /**
   * Determine the role of a message (Customer or Assistant)
   */
  private determineMessageRole(msg: Message): LlmMessageRole {
    const isFromAgent = msg.sender?.type === 'agent' ||
      msg.sender?.type === 'agent_bot' ||
      msg.sender_type === 'agent' ||
      msg.sender_type === 'agent_bot';

    if (isFromAgent) {
      return LlmMessageRole.Assistant;
    }

    // message_type: 0 = incoming (customer), 1 = outgoing (agent/bot)
    return msg.message_type === 0
      ? LlmMessageRole.User
      : LlmMessageRole.Assistant;
  }

  /**
   * Format message content with additional context
   */
  private formatMessageContent(msg: Message): string {
    let content = msg.content || '';

    // Handle reply context
    if (msg.content_attributes?.in_reply_to) {
      content = `[Replying to message ${msg.content_attributes.in_reply_to}]\n${content}`;
    }

    // Handle input select submissions
    const submittedValues = msg.content_attributes?.submitted_values;
    if (msg.content_type === 'input_select' && Array.isArray(submittedValues)) {
      content = this.appendSubmittedValues(content, submittedValues);
    }

    return content;
  }

  /**
   * Append submitted values to message content
   */
  private appendSubmittedValues(content: string, submittedValues: unknown[]): string {
    if (!Array.isArray(submittedValues) || submittedValues.length === 0) {
      return content;
    }

    const values = submittedValues as Array<{ title?: string; name?: string; value: unknown }>;
    const submittedText = values
      .map(v => `${v.title || v.name}: ${v.value}`)
      .join(', ');

    return submittedText
      ? `${content}\n[Selected: ${submittedText}]`
      : content;
  }

  /**
   * Resolves a Chatwoot conversation
   */
  async resolveConversation(
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number
  ): Promise<void> {
    this.validateChatwootInboxBridgeConfiguration(chatwootInboxBridge);

    try {
      await toggleStatusOfAConversation({
        baseUrl: chatwootInboxBridge.chatwootHost,
        headers: {
          'api_access_token': chatwootInboxBridge.chatwootAgentBotAccessToken,
          'Content-Type': 'application/json'
        },
        body: {
          status: 'resolved'
        },
        path: {
          account_id: chatwootInboxBridge.chatwootAccountId!,
          conversation_id: conversationId
        }
      });

      this.logger.info(`Resolved Chatwoot conversation ${conversationId}`);
    } catch (error) {
      this.logger.error('Failed to resolve Chatwoot conversation {*}', { conversationId, error: this.getErrorMessage(error) });
      throw error;
    }
  }

  /**
   * Opens a Chatwoot conversation
   */
  async openConversation(
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number
  ): Promise<void> {
    this.validateChatwootInboxBridgeConfiguration(chatwootInboxBridge);

    try {
      await toggleStatusOfAConversation({
        baseUrl: chatwootInboxBridge.chatwootHost,
        headers: {
          'api_access_token': chatwootInboxBridge.chatwootAgentBotAccessToken,
          'Content-Type': 'application/json'
        },
        body: {
          status: 'open'
        },
        path: {
          account_id: chatwootInboxBridge.chatwootAccountId!,
          conversation_id: conversationId
        }
      });

      this.logger.info(`Opened Chatwoot conversation ${conversationId}`);
    } catch (error) {
      this.logger.error('Failed to open Chatwoot conversation {*}', { conversationId, error: this.getErrorMessage(error) });
      throw error;
    }
  }

  async sendAttachments(
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number,
    attachmentIds: string[],
    tenantId: ObjectId,
    isPrivate: boolean = false
  ): Promise<void> {
    await this.sendAttachmentsWithOptions(
      chatwootInboxBridge,
      conversationId,
      attachmentIds,
      tenantId,
      { isPrivate }
    );
  }

  async sendAttachmentsInPrivateNotes(
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number,
    attachmentIds: string[],
    tenantId: ObjectId
  ): Promise<void> {
    await this.sendAttachmentsWithOptions(
      chatwootInboxBridge,
      conversationId,
      attachmentIds,
      tenantId,
      { isPrivate: true }
    );
  }

  private async sendAttachmentsWithOptions(
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number,
    attachmentIds: string[],
    tenantId: ObjectId,
    options: { isPrivate: boolean }
  ): Promise<void> {
    this.validateChatwootInboxBridgeConfiguration(chatwootInboxBridge);

    try {
      const formData = await this.buildAttachmentFormData(attachmentIds, tenantId);

      if (options.isPrivate) {
        formData.append('private', 'true');
      }

      const result = await this.sendFormDataToChatwoot(
        chatwootInboxBridge,
        conversationId,
        formData
      );

      const messageType = options.isPrivate ? 'private note' : 'message';
      this.logger.info(`Sent ${messageType} with attachments to Chatwoot conversation ${conversationId}, message ID: ${result.id}`);
    } catch (error) {
      const messageType = options.isPrivate ? 'private note' : 'message';
      this.logger.error('Failed to send message with attachments to Chatwoot {*}', { messageType, error: this.getErrorMessage(error) });
      throw error;
    }
  }

  private async buildAttachmentFormData(
    attachmentIds: string[],
    tenantId: ObjectId
  ): Promise<FormData> {
    const formData = new FormData();
    formData.append('content', '');
    formData.append('message_type', 'outgoing');

    for (const attachmentId of attachmentIds) {
      try {
        const attachment = await this.businessStorage.findAttachmentById(tenantId, attachmentId);
        if (!attachment) {
          this.logger.warn(`Attachment ${attachmentId} not found, skipping`);
          continue;
        }

        const blob = await this.createAttachmentBlob(attachment);
        formData.append('attachments[]', blob, attachment.originalName || attachment.filename);
      } catch (attachmentError) {
        const message = attachmentError instanceof Error ? attachmentError.message : String(attachmentError);
        const stack = attachmentError instanceof Error ? attachmentError.stack : undefined;

        this.logger.error('Failed to process attachment {*}', { attachmentId, error: message });
      }
    }

    return formData;
  }

  private async createAttachmentBlob(attachment: { fileUrl: string; mimeType: string }): Promise<Blob> {
    const fileBuffer = await this.gcpStorageService.downloadFile(attachment.fileUrl);
    const uint8Array = new Uint8Array(fileBuffer);
    return new Blob([uint8Array], { type: attachment.mimeType });
  }

  private async sendFormDataToChatwoot(
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: string | number,
    formData: FormData
  ): Promise<{ id: number }> {
    const url = `${chatwootInboxBridge.chatwootHost}/api/v1/accounts/${chatwootInboxBridge.chatwootAccountId}/conversations/${conversationId}/messages`;

    const response = await fetch(url, {
      method: 'POST',
      headers: new Headers({
        'api_access_token': chatwootInboxBridge.chatwootAgentBotAccessToken!,
      }),
      body: formData as any,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Chatwoot API error: ${response.status} ${response.statusText} - ${errorText}`);
    }

    return (await response.json()) as any;
  }

  /**
   * Validates that the Chatwoot inbox configuration is complete
   */
  private validateChatwootInboxBridgeConfiguration(chatwootInboxBridge: ExternalChatwootInboxBridge): void {
    if (!chatwootInboxBridge.chatwootHost || !chatwootInboxBridge.chatwootAgentBotAccessToken || !chatwootInboxBridge.chatwootAccountId) {
      throw new Error('Chatwoot inbox configuration is incomplete');
    }
  }

  /**
   * Safely extract error message from unknown error type
   */
  private getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'Unknown error';
  }
}
