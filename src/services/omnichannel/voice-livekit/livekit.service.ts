import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { AccessToken, AgentDispatchClient } from 'livekit-server-sdk';
import { ObjectId } from 'mongodb';
import { LivekitJobMetadata } from '../../../collections/omnichannel.collections.js';
import { VoiceCallStatus } from '../../../schemas/enums.schema.js';
import { VoiceStorage } from '../../../storage/voice-storage.js';
import { env } from '../../../config/env.config.js';

@injectable()
export class LivekitService {
    private readonly logger = getLogger(LivekitService.name);
    private readonly agentDispatchClient: AgentDispatchClient;

    constructor(
        private readonly voiceStorage: VoiceStorage,
    ) {
        const livekitApiKey = env('LIVEKIT_API_KEY');
        const livekitApiSecret = env('LIVEKIT_API_SECRET');
        const livekitUrl = env('LIVEKIT_API_URL') || 'https://api.livekit.cloud';
        this.agentDispatchClient = new AgentDispatchClient(livekitUrl, livekitApiKey, livekitApiSecret);
        this.logger.info('LiveKit service initialized');
    }

    /**
     * Generate a room access token for a participant and ensure room exists with metadata
     */
    async generateRoomToken(
        roomName: string,
        participantIdentity: string,
        participantName: string,
        metadata: LivekitJobMetadata
    ): Promise<{ token: string; serverUrl: string; }> {
        try {
            // Ensure we have WebSocket URL for client connection
            let livekitUrl = env('LIVEKIT_API_URL') || 'wss://api.livekit.cloud';

            // Convert HTTP URLs to WebSocket URLs for client connection
            if (livekitUrl.startsWith('https://')) {
                livekitUrl = livekitUrl.replace('https://', 'wss://');
            } else if (livekitUrl.startsWith('http://')) {
                livekitUrl = livekitUrl.replace('http://', 'wss://');
            }

            // Ensure room exists with metadata if provided
            const dispatch = await this.agentDispatchClient.createDispatch(roomName, 'sales_assistant_voice_livekit_agent', {
                metadata: JSON.stringify(metadata)
            });

            this.logger.info(`Voice assistant agent dispatched to room ${roomName}`, {
                dispatchId: dispatch?.id,
                agentName: 'sales_assistant_voice_livekit_agent',
                metadata: JSON.stringify(metadata),
            });

            // Create access token
            const token = new AccessToken(
                env('LIVEKIT_API_KEY'),
                env('LIVEKIT_API_SECRET'),
                {
                    identity: participantIdentity,
                    name: participantName,
                    ttl: '1h'
                }
            );

            // Add room permissions
            token.addGrant({
                room: roomName,
                roomJoin: true,
                canPublish: true,
                canSubscribe: true,
                canPublishData: true,
                canSubscribeMetrics: true
            });

            const jwt = await token.toJwt();
            return {
                token: jwt,
                serverUrl: livekitUrl
            };
        } catch (error) {
            const errMsg = error instanceof Error ? error.message : String(error);
            const stack = error as Error;
            this.logger.error(`Failed to generate room token: ${errMsg}`, stack);
            throw error;
        }
    }

    /**
     * Get call status and room information
     */
    async getCallStatus(sessionId: string, tenantId: ObjectId): Promise<{
        sessionId: string;
        status: VoiceCallStatus;
        roomName: string;
        participantCount: number;
        duration?: number;
        errorMessage?: string;
    }> {
        try {
            const session = await this.voiceStorage.findSessionByIdAndTenant(new ObjectId(sessionId), new ObjectId(tenantId));

            if (!session) {
                throw new Error('Voice session not found');
            }

            let participantCount = 0;
            let errorMessage: string | undefined;

            // TODO: Get room information from LiveKit when API is available
            // For now, use participant count from session data
            participantCount = session.participants?.length || 0;

            // Calculate duration
            let duration: number | undefined;
            if (session.startedAt) {
                const endTime = session.endedAt || new Date();
                duration = Math.floor((endTime.getTime() - session.startedAt.getTime()) / 1000);
            }

            return {
                sessionId,
                status: session.callStatus,
                roomName: session.roomName,
                participantCount,
                duration,
                errorMessage
            };
        } catch (error) {
            const errMsg = error instanceof Error ? error.message : String(error);
            const stack = error as Error;
            this.logger.error(`Failed to get call status: ${errMsg}`, stack);
            throw error;
        }
    }
}
