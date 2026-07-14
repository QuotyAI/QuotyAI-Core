import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ChatwootWebhookPayload } from '../../../chatwoot/chatwoot-webhook.dto.js';
import { ExternalChatwootInboxBridge } from '../../../schemas/omnichannel/chatwoot.schema.js';
import { AssistantRole as AssistantRoleEnum } from '../../../schemas/enums.schema.js';
import { InboxBridgeType } from '../../../schemas/enums.schema.js';
import { ManagementBusinessAssistantChatbot } from '../../assistants/management-assistant.chatbot.js';
import { TenantStorage } from '../../../storage/tenant-storage.js';
import { UnifiedSalesAssistantChatbotService } from '../../assistants/unified-sales-assistant-chatbot.service.js';
import { ChatwootChannelInput, ChatwootAttachment } from '../../assistants/inbox-adapters/channel-inputs.js';
import { ConversationTaskQueueService } from '../shared/conversation-task-queue.service.js';
import { ObjectId } from 'mongodb';

// Use enum values for comparison
const AssistantRole = AssistantRoleEnum;

@injectable()
export class ChatwootWebhookProcessorService {
  private readonly logger = getLogger(ChatwootWebhookProcessorService.name);

  constructor(
    private readonly tenantStorage: TenantStorage,
    private readonly accountantAssistantChatbot: ManagementBusinessAssistantChatbot,
    private readonly unifiedChatbotService: UnifiedSalesAssistantChatbotService,
    private readonly chatbotQueueService: ConversationTaskQueueService
  ) {
    this.logger.info('ChatwootCallbacksService initialized');
  }

  async findTenantByChatwootAccountId(chatwootAccountId: string): Promise<any> {
    return this.tenantStorage.findTenantByChatwootAccountId(chatwootAccountId);
  }

  async processWebhookEvent(payload: ChatwootWebhookPayload, tenantId: ObjectId, chatwootInboxBridge: ExternalChatwootInboxBridge): Promise<void> {
    const event = payload.event;
    switch (event) {
      case 'conversation_created':
        await this.handleConversationCreated(payload, tenantId, chatwootInboxBridge);
        break;

      case 'conversation_updated':
        await this.handleConversationUpdated(payload, tenantId, chatwootInboxBridge);
        break;

      case 'conversation_status_changed':
        await this.handleConversationStatusChanged(payload, tenantId, chatwootInboxBridge);
        break;

      case 'message_created':
        await this.handleMessageCreated(payload, tenantId, chatwootInboxBridge);
        break;

      case 'message_updated':
        await this.handleMessageUpdated(payload, tenantId, chatwootInboxBridge);
        break;

      case 'webwidget_triggered':
        await this.handleWebwidgetTriggered(payload, tenantId, chatwootInboxBridge);
        break;

      default:
        this.logger.info(`Unhandled webhook event: ${event}`);
    }
  }

  private async handleConversationCreated(payload: ChatwootWebhookPayload, tenantId: ObjectId, chatwootInboxBridge: ExternalChatwootInboxBridge): Promise<void> {
    this.logger.info(`Handling conversation created for tenant: ${tenantId}`);

    const conversation = payload.conversation;
    if (!conversation) {
      this.logger.warn('No conversation data in conversation_created event');
      return;
    }

    // TODO: Implement conversation creation logic
    // This could involve:
    // - Creating a corresponding conversation record in your system
    // - Initializing pricing context
    // - Setting up conversation metadata
    // - Triggering welcome messages or automated responses

    this.logger.info(`Conversation ${conversation.id} created for tenant ${tenantId}`);
  }

  private async handleConversationUpdated(payload: ChatwootWebhookPayload, tenantId: ObjectId, chatwootInboxBridge: ExternalChatwootInboxBridge): Promise<void> {
    this.logger.info(`Handling conversation updated for tenant: ${tenantId}`);

    const conversation = payload.conversation;
    if (!conversation) {
      this.logger.warn('No conversation data in conversation_updated event');
      return;
    }

    // TODO: Implement conversation update logic
    // This could involve:
    // - Updating conversation metadata
    // - Handling label changes
    // - Processing custom attribute updates
    // - Triggering follow-up actions based on changes

    this.logger.info(`Conversation ${conversation.id} updated for tenant ${tenantId}`);
  }

  private async handleConversationStatusChanged(payload: ChatwootWebhookPayload, tenantId: ObjectId, chatwootInboxBridge: ExternalChatwootInboxBridge): Promise<void> {
    this.logger.info(`Handling conversation status changed for tenant: ${tenantId}`);

    const conversation = payload.conversation;
    if (!conversation) {
      this.logger.warn('No conversation data in conversation_status_changed event');
      return;
    }

    // TODO: Implement conversation status change logic
    // This could involve:
    // - Handling resolution/closure logic
    // - Triggering post-conversation actions
    // - Updating billing or analytics
    // - Sending satisfaction surveys

    this.logger.info(`Conversation ${conversation.id} status changed to ${conversation.status} for tenant ${tenantId}`);
  }

  private async handleMessageCreated(payload: ChatwootWebhookPayload, tenantId: ObjectId, chatwootInboxBridge: ExternalChatwootInboxBridge): Promise<void> {
    const message = payload.content;

    if (!message && !payload.attachments) {
      this.logger.warn('No message data in message_created event');
      return;
    }

    try {
      if (chatwootInboxBridge?.assistantId && chatwootInboxBridge?.assistantRole) {
        const conversationId = payload.conversation.id;
        const conversationKey = `${tenantId}:${conversationId}`;

        await this.chatbotQueueService.enqueue(conversationKey, async (context) => {
          this.logger.debug(`ChatwootCallbackService => ${chatwootInboxBridge.assistantRole} assistant: ${tenantId}, content: ${payload.content || 'attachment'}`);

          if (chatwootInboxBridge.assistantRole === AssistantRole.MANAGEMENT) {
            await this.accountantAssistantChatbot.handleChatwootMessage(tenantId, payload, chatwootInboxBridge, context);
          } else if (chatwootInboxBridge.assistantRole === AssistantRole.SALES && chatwootInboxBridge.assistantId) {
            // Use processIncomingMessage for UnifiedChatbotService (Sales assistant)
            // Build channel input for Chatwoot
            // Map Chatwoot attachments to the expected format
            const attachments: ChatwootAttachment[] = payload.attachments
              ?.filter(att => att.id != null && att.file_type != null)
              .map(att => ({
                id: att.id!,
                file_type: att.file_type!,
                url: (att as any).data_url || (att as any).image_url || '',
              })) || [];

            const input: ChatwootChannelInput = {
              tenantId,
              conversationId,
              message: payload.content || '',
              payload,
              chatwootInboxBridge,
              attachments: attachments.length > 0 ? attachments : undefined,
            };

            await this.unifiedChatbotService.processIncomingMessage(
              InboxBridgeType.CHATWOOT,
              tenantId,
              new ObjectId(chatwootInboxBridge.assistantId),
              input,
              context.signal || new AbortController().signal
            );
          } else {
            this.logger.warn(`No matching assistant role for chatbot: ${chatwootInboxBridge.assistantRole}`);
          }
        });
      } else {
        this.logger.warn(`No assistantId or assistantRole linked to Chatwoot inbox: ${chatwootInboxBridge._id}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to generate AI response for message {*}', { messageId: payload.id, error: message, stack });
      // Continue processing - don't fail the webhook
    }
  }

  private async handleMessageUpdated(payload: ChatwootWebhookPayload, tenantId: ObjectId, bot?: ExternalChatwootInboxBridge): Promise<void> {
    this.logger.info(`Handling message updated for tenant: ${tenantId}`);

    const message = payload.content;
    if (!message) {
      this.logger.warn('No message data in message_updated event');
      return;
    }

    // TODO: Implement message update logic
    // This could involve:
    // - Handling message edits
    // - Updating pricing calculations if content changed
    // - Re-processing automated responses

    this.logger.info(`Message ${payload.id} updated for tenant ${tenantId}`);
  }

  private async handleWebwidgetTriggered(payload: ChatwootWebhookPayload, tenantId: ObjectId, chatwootInboxBridge: ExternalChatwootInboxBridge): Promise<void> {
    this.logger.info(`Handling webwidget triggered for tenant: ${tenantId}`);

    // TODO: Implement webwidget trigger logic
    // This could involve:
    // - Tracking widget interactions
    // - Initializing conversation contexts
    // - Setting up automated greetings
    // - Collecting analytics data

    this.logger.info(`Webwidget triggered for tenant ${tenantId}`);
  }
}
