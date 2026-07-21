import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { UnifiedChatbotService } from '../unified-sales-assistant-chatbot.service.js';
import { UnifiedNativeInboxConversationService } from '../../omnichannel/unified-native-inbox-conversation.service.js';
import { ConversationStorage } from '../../../storage/omnichannel/conversation-storage.js';
import { ChatwootInboxBridgeService } from '../../omnichannel/chatwoot/chatwoot-inbox-bridge.service.js';
import { BusinessStorage } from '../../../storage/businesses/business-storage.js';
import { NativeInboxChannelType, InboxBridgeType, UnifiedInboxChannelType, SenderTypeEnum, InternalMessageType, MessageDirection } from '../../../schemas/enums.schema.js';
import { ChannelInput, ChatwootChannelInput, TelegramChannelInput, FacebookChannelInput } from '../inbox-adapters/channel-inputs.js';
import { ConversationAiAssignment } from '../../../schemas/omnichannel/native-inbox-common.schema.js';
import { BusinessEntityDoc } from '../../../collections/businesses.collections.js';
import { NativeInboxConversationDoc } from '../../../collections/omnichannel.collections.js';

export interface SilentSuggestionResult {
  suggestion: string;
  runId: ObjectId;
}

@injectable()
export class SilentSuggestionService {
  private readonly logger = getLogger(SilentSuggestionService.name);

  constructor(
    private readonly unifiedChatbot: UnifiedChatbotService,
    private readonly conversationService: UnifiedNativeInboxConversationService,
    private readonly conversationStorage: ConversationStorage,
    private readonly chatwootBridgeService: ChatwootInboxBridgeService,
    private readonly businessStorage: BusinessStorage,
  ) {
    this.logger.info('SilentSuggestionService initialized');
  }

  /**
   * Generate a silent AI suggestion for a conversation.
   * Resolves the assistant dynamically if the conversation is in DYNAMIC_LATEST mode,
   * otherwise uses the fixed assistant. Runs the AI pipeline without sending to the customer.
   */
  async generateSilentSuggestion(
    tenantId: ObjectId,
    conversationId: ObjectId,
  ): Promise<SilentSuggestionResult> {
    this.logger.info(`Generating silent suggestion for conversation ${conversationId}, tenant ${tenantId}`);

    const conversation = await this.conversationStorage.getConversationById(conversationId, tenantId);
    if (!conversation) {
      throw new Error(`Conversation not found: ${conversationId}`);
    }

    const assignment = conversation.aiReplyAssistantAssignment;
    if (!assignment) {
      throw new Error(`Conversation ${conversationId} has no AI assignment`);
    }

    // Resolve assistant from assignment
    const { businessEntity, environmentName } = await this.resolveFromAssignment(tenantId, assignment);

    // Build minimal channel input for suggestion
    const input = await this.buildSuggestionInput(conversation, tenantId);

    // Generate silent suggestion
    const result = await this.unifiedChatbot.generateSilentSuggestionOnly(
      conversation.channel as UnifiedInboxChannelType,
      tenantId,
      businessEntity._id,
      environmentName,
      input,
      new AbortController().signal,
    );

    const suggestionText = result.messages.join('\n\n');

    // Store suggestion as internal note (visible to agents, not customers)
    await this.storeSuggestionAsInternalMessage(
      conversation.channel as UnifiedInboxChannelType,
      conversationId,
      tenantId,
      conversation.inboxId,
      suggestionText,
      result.assistantPipelineRunId,
    );

    this.logger.info(`Silent suggestion generated for conversation ${conversationId}, runId ${result.assistantPipelineRunId}`);

    return {
      suggestion: suggestionText,
      runId: result.assistantPipelineRunId,
    };
  }

  private async resolveFromAssignment(
    tenantId: ObjectId,
    assignment: ConversationAiAssignment,
  ): Promise<{ businessEntity: BusinessEntityDoc; environmentName: string }> {
    if (!assignment.businessEntityId) {
      throw new Error('Assignment requires businessEntityId');
    }

    const environmentName = assignment.environmentName ?? 'production';

    const businessEntity = await this.businessStorage.getBusinessEntityById(
      tenantId,
      assignment.businessEntityId,
    );
    if (!businessEntity) {
      throw new Error(`Business entity not found: ${assignment.businessEntityId}`);
    }

    return { businessEntity, environmentName };
  }

  private async buildSuggestionInput(
    conversation: NativeInboxConversationDoc,
    tenantId: ObjectId,
  ): Promise<ChannelInput> {
    const channel = conversation.channel as UnifiedInboxChannelType;

    if (channel === InboxBridgeType.CHATWOOT) {
      const bridge = await this.chatwootBridgeService.findOneChatwootInboxBridge(conversation.inboxId.toString(), tenantId);
      if (!bridge) {
        throw new Error(`Chatwoot inbox bridge not found: ${conversation.inboxId}`);
      }

      const input: ChatwootChannelInput = {
        tenantId,
        conversationId: parseInt(conversation.externalId),
        message: '',
        payload: {
          event: 'message_created',
          conversation: { id: parseInt(conversation.externalId) },
          sender: { id: 0, name: 'Suggestion Request' },
        } as any,
        chatwootInboxBridge: bridge,
      };
      return input;
    }

    if (channel === NativeInboxChannelType.TELEGRAM) {
      const input: TelegramChannelInput = {
        tenantId,
        conversationId: new ObjectId(conversation.externalId),
        message: '',
        chatId: conversation.externalId,
        senderId: conversation.contactId?.toString() || '',
        inbox: { _id: conversation.inboxId } as any,
        inboxId: conversation.inboxId,
      };
      return input;
    }

    if (channel === NativeInboxChannelType.FACEBOOK) {
      const input: FacebookChannelInput = {
        tenantId,
        conversationId: new ObjectId(conversation.externalId),
        message: '',
        pageId: '',
        psid: conversation.externalId,
        senderId: conversation.contactId?.toString() || '',
        inbox: { _id: conversation.inboxId } as any,
        inboxId: conversation.inboxId,
      };
      return input;
    }

    throw new Error('Unsupported channel in buildSuggestionInput');
  }

  private async storeSuggestionAsInternalMessage(
    channelType: UnifiedInboxChannelType,
    conversationId: ObjectId,
    tenantId: ObjectId,
    inboxId: ObjectId,
    text: string,
    runId: ObjectId,
  ): Promise<void> {
    try {
      await this.conversationService.storeInternalMessage(
        channelType as NativeInboxChannelType,
        conversationId,
        tenantId,
        inboxId,
        { type: SenderTypeEnum.AI_CHAT_AGENT, id: '' },
        text,
        InternalMessageType.NOTE,
        { runId: runId.toString(), suggestion: true },
      );
    } catch (error) {
      this.logger.warn(`Failed to store suggestion as internal message: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
