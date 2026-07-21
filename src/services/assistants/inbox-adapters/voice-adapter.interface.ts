import { ISkilledAgentRunContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import { BusinessEntityDoc } from '../../../collections/businesses.collections.js';
import { LlmConversationHistoryMessage, UnifiedConversationId } from '../../../schemas/common.schema.js';
import { ObjectId } from 'mongodb';

/**
 * Voice channel types supported by the unified voicebot service
 */
export enum UnifiedVoiceChannelType {
  Livekit = 'livekit',
  Twilio = 'twilio',
  Vonage = 'vonage',
}

/**
 * Response from a voice channel adapter after processing a call
 */
export interface VoiceAdapterResponse {
  /** Audio content to send to the customer */
  audioContent: Buffer | null;
  /** Whether handover to human agent occurred */
  handoverOccurred: boolean;
}

/**
 * Voice-specific input data for building channel context
 */
export interface VoiceChannelContextInput {
  /** The tenant ID */
  tenantId: ObjectId;
  /** The conversation/session ID */
  conversationId: UnifiedConversationId;
  /** The message (transcribed text) */
  message: string;
  /** STT transcription of user's speech */
  transcribedText?: string;
  /** Audio buffer of user's speech */
  audioBuffer?: Buffer;
  /** Call metadata (duration, quality, etc.) */
  callMetadata?: Record<string, unknown>;
  /** LiveKit-specific: room name */
  roomName?: string;
  /** LiveKit-specific: participant identity */
  participantIdentity?: string;
}

/**
 * Voice-specific data returned after building channel context
 * Note: Previously extended ChannelContextResult, now defines its own properties
 */
export interface VoiceChannelContextResult {
  /** The conversation/session ID */
  conversationId: string;
  /** Channel-specific metadata for the AI context */
  channelMetadata: Record<string, unknown>;
  /** Updated conversation history */
  conversationHistory: LlmConversationHistoryMessage[];
  /** STT transcription of user's speech */
  transcribedText?: string;
  /** Audio buffer reference for TTS generation */
  audioBuffer?: Buffer;
  /** Call-specific metadata */
  callMetadata?: Record<string, unknown>;
}

/**
 * Interface for voice channel adapters in the unified voicebot service.
 * Each voice channel (LiveKit, Twilio, Vonage) implements this interface
 * to provide channel-specific voice handling.
 */
export interface IVoiceAdapter {
  /** Get the channel type this adapter handles */
  readonly channelType: UnifiedVoiceChannelType;

  /**
   * Build the channel-specific context for the voice AI agent.
   * This method extracts channel-specific data and formats it for the unified service.
   */
  buildChannelContext(
    tenantId: ObjectId,
    businessEntity: BusinessEntityDoc,
    environmentName: string,
    input: VoiceChannelContextInput,
    abortSignal: AbortSignal
  ): Promise<VoiceChannelContextResult>;

  /**
   * Send AI-generated voice response back to the channel.
   * @param conversationId The conversation/session ID
   * @param audioContent The audio content to send
   * @param context The full sales skill context
   */
  sendVoiceResponse(
    conversationId: UnifiedConversationId,
    audioContent: Buffer | null,
    context: ISkilledAgentRunContext
  ): Promise<void>;

  /**
   * Handle voice activity detection events.
   */
  handleVoiceActivity(
    conversationId: UnifiedConversationId,
    isSpeaking: boolean,
    context: ISkilledAgentRunContext
  ): Promise<void>;

  /**
   * Handle call disconnection events.
   */
  handleDisconnect(
    conversationId: UnifiedConversationId,
    reason: string,
    context: ISkilledAgentRunContext
  ): Promise<void>;

  /**
   * Check if this adapter can handle the given channel type.
   */
  canHandle(channelType: UnifiedVoiceChannelType): boolean;
}
