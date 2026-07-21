import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { SendingMessageMode } from '../../../schemas/enums.schema.js';
import { ConversationStateService } from '../sales-assistant-conversation-state.service.js';
import { BusinessStorage } from '../../../storage/businesses/business-storage.js';
import { IChatAdapter } from '../inbox-adapters/chat-adapter.interface.js';
import { ISkilledAgentRunContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import { BusinessEntityDoc } from '../../../collections/businesses.collections.js';
import { SalesAssistantQuickConfigDoc } from '../../../collections/assistants.collections.js';
import { UnifiedConversationId } from '../../../schemas/common.schema.js';

/**
 * Handles sending attachment files to conversations.
 * Resolves sending mode (silent vs active) and sends each attachment
 * from the provided attachment file IDs.
 */
@injectable()
export class AttachmentSendingService {
  private readonly logger = getLogger(AttachmentSendingService.name);

  constructor(
    private readonly businessStorage: BusinessStorage,
    private readonly conversationStateService: ConversationStateService,
  ) {}

  async sendAttachments(
    adapter: IChatAdapter,
    conversationId: UnifiedConversationId,
    attachmentFileIds: string[],
    businessEntity: BusinessEntityDoc,
    salesAssistantQuickConfig: SalesAssistantQuickConfigDoc,
    context: ISkilledAgentRunContext,
    tenantId: ObjectId,
  ): Promise<void> {
    const channelContext = context.channelContext;
    let effectiveSendingMode: SendingMessageMode | undefined;

    if ('conversation' in channelContext && channelContext.conversation?.aiReplyAssistantAssignment?.sendingMessageMode) {
      effectiveSendingMode = channelContext.conversation.aiReplyAssistantAssignment.sendingMessageMode;
    }

    const isSilentMode = (effectiveSendingMode || salesAssistantQuickConfig?.sendingMessageMode) === SendingMessageMode.SILENT;

    if (isSilentMode) {
      this.logger.debug('Silent mode: Not sending attachments');
      return;
    }

    this.logger.debug(`Processing ${attachmentFileIds.length} attachments`);

    for (const attachmentId of attachmentFileIds) {
      try {
        const attachment = await this.businessStorage.findAttachmentById(
          tenantId,
          attachmentId,
        );
        if (!attachment) {
          this.logger.warn(`Attachment ${attachmentId} not found in database`);
          continue;
        }
        await adapter.sendAttachment(
          conversationId,
          attachment.fileUrl,
          attachment.mimeType,
          context,
        );
        await this.conversationStateService.addSentAttachmentId(
          tenantId,
          conversationId,
          attachmentId,
        );
      } catch (error) {
        this.logger.error(`Failed to send attachment ${attachmentId}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
  }
}