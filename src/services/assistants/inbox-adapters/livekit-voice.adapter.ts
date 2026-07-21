import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { IVoiceAdapter, UnifiedVoiceChannelType, VoiceChannelContextInput, VoiceChannelContextResult } from './voice-adapter.interface.js';
import { BusinessEntityDoc } from '../../../collections/businesses.collections.js';
import { ISkilledAgentRunContext, IVoiceChannelContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import { VoiceTranscriptService } from '../../voice-transcript.service.js';
import { ConversationStateService } from '../sales-assistant-conversation-state.service.js';
import { BusinessStorage } from '../../../storage/businesses/business-storage.js';
import { LlmMessageRole, VoiceInboxChannelType } from '../../../schemas/enums.schema.js';
import { LlmConversationHistoryMessage, UnifiedConversationId } from '../../../schemas/common.schema.js';
import { ConversationStorage } from '../../../storage/omnichannel/conversation-storage.js';
import { ObjectId } from 'mongodb';
import jsonSchemaRefParser from '@apidevtools/json-schema-ref-parser';
import { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';
import { SalesAssistantQuickConfigDoc } from '../../../collections/assistants.collections.js';

/**
 * Input for building LiveKit voice run context
 */
export interface LivekitVoiceRunContextInput {
  conversationId: UnifiedConversationId;
  voiceSessionId: string;
  roomName?: string;
  participantIdentity?: string;
  transcribedText?: string;
  audioBuffer?: Buffer;
  callMetadata?: Record<string, unknown>;
}

/**
 * LiveKit Voice Adapter
 * Handles voice interactions for LiveKit-based voice inboxes
 */
@injectable()
export class LivekitVoiceAdapter implements IVoiceAdapter {
  readonly channelType = UnifiedVoiceChannelType.Livekit;
  private readonly logger = getLogger(LivekitVoiceAdapter.name);

  constructor(
    private readonly voiceTranscriptService: VoiceTranscriptService,
    private readonly conversationStateManager: ConversationStateService,
    private readonly businessStorage: BusinessStorage,
    private readonly conversationStorage: ConversationStorage,
  ) { }

  /**
   * Build the LiveKit-specific context for the voice AI agent
   */
  async buildChannelContext(
    tenantId: ObjectId,
    businessEntity: BusinessEntityDoc,
    environmentName: string,
    input: VoiceChannelContextInput,
    abortSignal: AbortSignal
  ): Promise<VoiceChannelContextResult> {
    this.logger.info(`Building LiveKit context for conversation ${input.conversationId}`);

    // Get conversation history from transcript service
    const conversationHistory = await this.voiceTranscriptService.getTranscripts(input.conversationId.value);

    // Convert transcript to AIMessageFormat
    const formattedHistory: LlmConversationHistoryMessage[] = this.convertTranscriptsToMessages(conversationHistory);

    // Add transcribed text from input if available
    if (input.transcribedText) {
      formattedHistory.push({
        messageContent: input.transcribedText,
        role: LlmMessageRole.User,
        createdAt: new Date(),
      });
    }

    return {
      conversationId: input.conversationId.value,
      channelMetadata: {
        roomName: input.roomName,
        participantIdentity: input.participantIdentity,
      },
      conversationHistory: formattedHistory,
      transcribedText: input.transcribedText,
      audioBuffer: input.audioBuffer,
      callMetadata: input.callMetadata,
    };
  }

  /**
   * Send AI-generated voice response through LiveKit
   */
  async sendVoiceResponse(
    conversationId: UnifiedConversationId,
    audioContent: Buffer | null,
    context: ISkilledAgentRunContext
  ): Promise<void> {
    this.logger.info(`Sending LiveKit voice response for conversation ${conversationId.value}`);

    // Voice response is handled by the LiveKit agent session directly
    // This method can be used for additional processing if needed
    if (audioContent) {
      this.logger.debug(`Audio content size: ${audioContent.length} bytes`);
    }
  }

  /**
   * Handle voice activity detection events
   */
  async handleVoiceActivity(
    conversationId: UnifiedConversationId,
    isSpeaking: boolean,
    context: ISkilledAgentRunContext
  ): Promise<void> {
    this.logger.debug(`Voice activity for ${conversationId.value}: isSpeaking=${isSpeaking}`);

    // Update transcript with VAD event if needed
    if (isSpeaking) {
      // User started speaking - could trigger AI listening state
    } else {
      // User stopped speaking - could trigger AI response generation
    }
  }

  /**
   * Handle call disconnection events
   */
  async handleDisconnect(
    conversationId: UnifiedConversationId,
    reason: string,
    context: ISkilledAgentRunContext
  ): Promise<void> {
    this.logger.info(`LiveKit call disconnected for ${conversationId.value}: ${reason}`);
  }

  /**
   * Check if this adapter can handle the given channel type
   */
  canHandle(channelType: UnifiedVoiceChannelType): boolean {
    return channelType === this.channelType;
  }

  /**
   * Build the full ISkilledAgentRunContext for the voice AI agent
   * Similar to how chat adapters build their context
   */
  async buildSkilledAgentRunContext(
    tenantId: ObjectId,
    businessEntity: BusinessEntityDoc,
    environmentName: string,
    input: LivekitVoiceRunContextInput,
    llmConfig: LangchainInitModelConfigDoc,
    abortSignal: AbortSignal,
  ): Promise<ISkilledAgentRunContext> {
    const conversationId = input.conversationId;

    // Get conversation history from transcript service
    const transcripts = await this.voiceTranscriptService.getTranscripts(conversationId.value);
    const conversationHistory: LlmConversationHistoryMessage[] = this.convertTranscriptsToMessages(transcripts);

    // Add transcribed text from input if available
    if (input.transcribedText) {
      conversationHistory.push({
        messageContent: input.transcribedText,
        role: LlmMessageRole.User,
        createdAt: new Date(),
      });
    }

    // Get or create conversation state
    const conversationState = await this.conversationStateManager.getOrCreateConversationState(
      tenantId,
      conversationId
    );

    const salesAssistantQuickConfig: SalesAssistantQuickConfigDoc =
      businessEntity.codeBase?.environments[environmentName]?.salesAssistantQuickConfig ?? {};

    // Get integrations
    const integrations = await this.businessStorage.findAllIntegrationsByBusinessEntity(
      businessEntity._id
    );

    // Build the base context
    const context: ISkilledAgentRunContext = {
      tenantId,
      businessEntity,
      environmentName,
      salesAssistantQuickConfig,
      integrations,
      customerName: undefined,
      conversationState,
      conversationHistory,
      unifiedConversationId: conversationId,
      toolsLlmConfig: llmConfig,
      abortSignal,
      channelContext: await this.buildVoiceChannelContext(tenantId, input),
      handoverOccurred: false
    };

    return context;
  }

  /**
   * Build the voice channel context
   */
  private async buildVoiceChannelContext(tenantId: ObjectId, input: LivekitVoiceRunContextInput): Promise<IVoiceChannelContext> {
    // Load conversation and contact for channel context
    const conversation = await this.conversationStorage.getConversationById(
      new ObjectId(input.conversationId.value),
      tenantId
    );

    let contact = undefined;
    if (conversation?.contactId) {
      contact = await this.conversationStorage.getContactById(conversation.contactId, conversation.tenantId);
    }

    return {
      channelType: VoiceInboxChannelType.LIVEKIT,
      voiceSessionId: input.voiceSessionId,
      contact: contact || undefined,
      conversation: conversation || undefined,
    };
  }

  /**
   * Convert transcript history to AIMessageFormat
   */
  private convertTranscriptsToMessages(transcripts: any[]): LlmConversationHistoryMessage[] {
    return transcripts.map((transcript) => ({
      messageContent: transcript.text || '',
      role: transcript.speaker === 'agent' ? LlmMessageRole.Assistant : LlmMessageRole.User,
      created_at: transcript.timestamp?.getTime(),
    }));
  }
}
