import { z } from 'zod';
import { InboxStatusSchema, VoiceProviderSchema, VoiceCallStatusSchema, VoiceCallDirectionSchema, VoiceLanguageSchema, TranscriptSpeakerSchema } from '../enums.schema.js';
import { MongoDbIdParamSchema } from '../common.schema.js';

// ============================================================================
// REQUEST SCHEMAS
// ============================================================================

/**
 * Voice settings for inbox creation/update
 */
export const VoiceSettingsSchema = z.object({
    greetingMessage: z.string().optional(),
    maxCallDuration: z.number().optional(),
    enableNoiseCancellation: z.boolean().optional(),
    voiceProvider: VoiceProviderSchema.optional(),
    voiceProfile: z.string().optional(),
    enableRecording: z.boolean().optional(),
    playDialtone: z.boolean().optional(),
    language: VoiceLanguageSchema.optional(),
}).meta({ ref: 'VoiceSettings' });
export type VoiceSettings = z.infer<typeof VoiceSettingsSchema>;

/**
 * DTO for creating a new voice inbox
 */
export const CreateVoiceInboxSchema = z.object({
    name: z.string().min(1).meta({ description: 'Name of the voice inbox' }),
    voiceSettings: VoiceSettingsSchema.optional(),
    businessEntityId: z.string().optional(),
    agentName: z.string().optional(),
}).meta({ ref: 'CreateVoiceInbox' });
export type CreateVoiceInbox = z.infer<typeof CreateVoiceInboxSchema>;

/**
 * DTO for updating a voice inbox
 */
export const UpdateVoiceInboxSchema = z.object({
    name: z.string().optional(),
    voiceSettings: VoiceSettingsSchema.optional(),
    businessEntityId: z.string().optional(),
    agentName: z.string().optional(),
    status: InboxStatusSchema.optional(),
}).meta({ ref: 'UpdateVoiceInbox' });
export type UpdateVoiceInbox = z.infer<typeof UpdateVoiceInboxSchema>;

/**
 * DTO for starting a voice call
 */
export const StartCallSchema = z.object({
    participantIdentity: z.string().min(1).meta({ description: 'Identity of the participant' }),
    participantName: z.string().optional(),
    voiceInboxId: z.string().optional(),
    language: VoiceLanguageSchema.optional(),
    businessEntityId: MongoDbIdParamSchema.meta({ description: 'Business entity ID' }),
    environmentName: z.string().meta({ description: 'Code-base environment name' }),
}).meta({ ref: 'StartCall' });
export type StartCall = z.infer<typeof StartCallSchema>;

// ============================================================================
// RESPONSE SCHEMAS
// ============================================================================

/**
 * Voice inbox response (public, without secrets)
 */
export const VoiceInboxResponseSchema = z.object({
    _id: MongoDbIdParamSchema,
    tenantId: MongoDbIdParamSchema,
    name: z.string(),
    status: InboxStatusSchema,
    voiceSettings: VoiceSettingsSchema.optional(),
    businessEntityId: MongoDbIdParamSchema.optional(),
    agentName: z.string().optional(),
    createdAt: z.date(),
    updatedAt: z.date().optional(),
}).strip().meta({ ref: 'VoiceInboxResponse' });
export type VoiceInboxResponse = z.infer<typeof VoiceInboxResponseSchema>;

/**
 * Call participant info
 */
export const CallParticipantSchema = z.object({
    identity: z.string(),
    displayName: z.string().optional(),
    isAgent: z.boolean().optional(),
    joinedAt: z.date().optional(),
    leftAt: z.date().optional(),
}).meta({ ref: 'CallParticipant' });
export type CallParticipant = z.infer<typeof CallParticipantSchema>;

/**
 * Transcript entry schema
 */
export const TranscriptEntrySchema = z.object({
    id: z.string(),
    timestamp: z.date(),
    speaker: TranscriptSpeakerSchema,
    text: z.string(),
    isPartial: z.boolean().optional(),
    confidence: z.number().optional(),
}).meta({ ref: 'TranscriptEntry' });
export type TranscriptEntry = z.infer<typeof TranscriptEntrySchema>;

/**
 * Voice session response
 */
export const VoiceSessionResponseSchema = z.object({
    _id: MongoDbIdParamSchema,
    tenantId: MongoDbIdParamSchema,
    voiceInboxId: z.string(),
    roomName: z.string(),
    roomSid: z.string().optional(),
    callDirection: VoiceCallDirectionSchema,
    callStatus: VoiceCallStatusSchema,
    participants: z.array(CallParticipantSchema).optional(),
    conversationId: z.string().optional(),
    contactId: z.string().optional(),
    businessEntityId: z.string().optional(),
    startedAt: z.date(),
    answeredAt: z.date().optional(),
    endedAt: z.date().optional(),
    duration: z.number().optional(),
    recordingUrl: z.string().optional(),
    egressId: z.string().optional(),
    transcript: z.array(TranscriptEntrySchema).optional(),
    errorMessage: z.string().optional(),
    language: VoiceLanguageSchema.optional(),
    createdAt: z.date(),
    updatedAt: z.date().optional(),
}).strip().meta({ ref: 'VoiceSessionResponse' });
export type VoiceSessionResponse = z.infer<typeof VoiceSessionResponseSchema>;

/**
 * Room token response
 */
export const RoomTokenResponseSchema = z.object({
    voiceSessionId: z.string(),
    roomName: z.string(),
    token: z.string(),
    serverUrl: z.string(),
}).strip().meta({ ref: 'RoomTokenResponse' });
export type RoomTokenResponse = z.infer<typeof RoomTokenResponseSchema>;

/**
 * Call status response
 */
export const CallStatusResponseSchema = z.object({
    sessionId: z.string(),
    status: VoiceCallStatusSchema,
    roomName: z.string(),
    participantCount: z.number(),
    duration: z.number().optional(),
    errorMessage: z.string().optional(),
}).strip().meta({ ref: 'CallStatusResponse' });
export type CallStatusResponse = z.infer<typeof CallStatusResponseSchema>;

/**
 * Generic operation result
 */
export const VoiceOperationResultSchema = z.object({
    success: z.boolean(),
    message: z.string().optional(),
    error: z.string().optional(),
}).strip().meta({ ref: 'VoiceOperationResult' });
export type VoiceOperationResult = z.infer<typeof VoiceOperationResultSchema>;

// ============================================================================
// PARAM SCHEMAS
// ============================================================================

/**
 * ID parameter schema for path parameters
 */
export const VoiceInboxIdParamSchema = z.object({
    id: z.string().meta({ description: 'Voice Inbox ID' }),
}).meta({ ref: 'VoiceInboxIdParam' });
export type VoiceInboxIdParam = z.infer<typeof VoiceInboxIdParamSchema>;

/**
 * Session ID parameter schema for path parameters
 */
export const SessionIdParamSchema = z.object({
    sessionId: z.string().meta({ description: 'Voice Session ID' }),
}).meta({ ref: 'SessionIdParam' });
export type SessionIdParam = z.infer<typeof SessionIdParamSchema>;

// ============================================================================
// TYPE ALIASES FOR BACKWARD COMPATIBILITY
// ============================================================================

export type CreateVoiceInboxDto = CreateVoiceInbox;
export type UpdateVoiceInboxDto = UpdateVoiceInbox;
export type StartCallDto = StartCall;
export type VoiceInboxResponseDto = VoiceInboxResponse;
export type RoomTokenResponseDto = RoomTokenResponse;
export type CallStatusResponseDto = CallStatusResponse;
export type VoiceOperationResultDto = VoiceOperationResult;
export type VoiceSettingsDto = VoiceSettings;
