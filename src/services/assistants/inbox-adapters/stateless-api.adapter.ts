import { injectable } from 'tsyringe';
import { ChannelInput, StatelessApiChannelInput } from './channel-inputs.js';
import { BaseNativeInboxChatAdapter } from './base-native-inbox-chat.adapter.js';
import { AdapterCapabilities, IConversationStateAdapter } from './chat-adapter.interface.js';
import { UnifiedInboxChannelType, StatelessApiChannelType, LlmMessageRole } from '../../../schemas/enums.schema.js';
import { ISkilledAgentRunContext, IStatelessApiChannelContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import { OmnichannelMessageAttachmentsService } from '../../omnichannel/shared/omnichannel-message-attachments.service.js';
import { BusinessStorage } from '../../../storage/businesses/business-storage.js';
import { BusinessEntityAttachmentsService } from '../../businesses/business-entity-attachments.service.js';
import { ConversationStateService } from '../sales-assistant-conversation-state.service.js';
import { LlmConversationHistoryMessage, UnifiedConversationId } from '../../../schemas/common.schema.js';
import { SalesAssistantConversationState } from '../../../schemas/assistants/sales-assistants.schema.js';
import { BusinessEntityDoc } from '../../../collections/businesses.collections.js';
import { UnifiedNativeInboxConversationService } from '../../omnichannel/unified-native-inbox-conversation.service.js';
import { ConversationStorage } from '../../../storage/omnichannel/conversation-storage.js';
import { ObjectId } from 'mongodb';
import { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';

@injectable()
export class StatelessApiAdapter extends BaseNativeInboxChatAdapter implements IConversationStateAdapter {
  readonly channelType: UnifiedInboxChannelType = StatelessApiChannelType.STATELESS_API;

  readonly capabilities: AdapterCapabilities = {
    supportsHandover: false,
    supportsSystemLog: false,
    supportsPrivateNotes: false,
    supportsStatusChange: false,
    supportsConversationState: true,
  };

  constructor(
    omnichannelMessageAttachmentsService: OmnichannelMessageAttachmentsService,
    businessEntityAttachmentsService: BusinessEntityAttachmentsService,
    businessStorage: BusinessStorage,
    salesAssistantConversationStateService: ConversationStateService,
    unifiedConversationService: UnifiedNativeInboxConversationService,
    conversationStorage: ConversationStorage,
  ) {
    super(
      omnichannelMessageAttachmentsService,
      businessEntityAttachmentsService,
      businessStorage,
      salesAssistantConversationStateService,
      unifiedConversationService,
      conversationStorage,
      StatelessApiAdapter.name
    );
  }

  getConversationId(input: ChannelInput): UnifiedConversationId {
    const slInput = input as StatelessApiChannelInput;
    return {
      channel: StatelessApiChannelType.STATELESS_API,
      value: slInput.conversationId.toString()
    };
  }

  getConversationState(input: ChannelInput): SalesAssistantConversationState | undefined {
    const slInput = input as StatelessApiChannelInput;
    return slInput.conversationState;
  }

  async buildSkilledAgentRunContext(
    tenantId: ObjectId,
    businessEntity: BusinessEntityDoc,
    environmentName: string,
    input: ChannelInput,
    llmConfig: LangchainInitModelConfigDoc,
    abortSignal: AbortSignal
  ): Promise<ISkilledAgentRunContext> {
    const slInput = input as StatelessApiChannelInput;
    const conversationId = this.getConversationId(input);

    const conversationHistory = await this.getConversationHistory(
      tenantId,
      input
    );

    const baseContext = await this.createRunContextWithCommonFields(
      tenantId,
      businessEntity,
      environmentName,
      conversationHistory,
      llmConfig,
      abortSignal,
      conversationId
    );

    const conversationState = slInput.conversationState ? {
      ...baseContext.conversationState,
      ...slInput.conversationState,
    } as any : baseContext.conversationState;

    const channelContext: IStatelessApiChannelContext = {
      channelType: StatelessApiChannelType.STATELESS_API,
      apiSessionId: conversationId.value,
    };

    return {
      ...baseContext,
      conversationState,
      customerName: slInput.customerName,
      channelContext,
    };
  }

  async getConversationHistory(
    tenantId: ObjectId,
    input: ChannelInput
  ): Promise<LlmConversationHistoryMessage[]> {
    const slInput = input as StatelessApiChannelInput;
    return slInput.conversationHistory || [];
  }

  async sendResponse(conversationId: UnifiedConversationId, messages: string[], context: ISkilledAgentRunContext): Promise<void> {
    this.logger.debug(`Stateless API: ${messages.length} message(s) will be returned via HTTP response for session ${conversationId.value}`);
  }

  async storeHandoverEvent(
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    isHandedOver: boolean,
    handedOverBy?: string,
    reason?: string
  ): Promise<void> {
    this.logger.debug(`Stateless API: handover event ${isHandedOver} not stored (stateless) for session ${conversationId.value}`);
  }

  async storeSystemLog(
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    logMessage: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    this.logger.debug(`Stateless API: system log not stored (stateless) for session ${conversationId.value}`);
  }

  async sendAttachment(
    conversationId: UnifiedConversationId,
    attachmentUrl: string,
    mimeType: string,
    context: ISkilledAgentRunContext
  ): Promise<void> {
    this.logger.debug(`Stateless API: attachment not sent (returned via HTTP response) for session ${conversationId.value}`);
  }
}
