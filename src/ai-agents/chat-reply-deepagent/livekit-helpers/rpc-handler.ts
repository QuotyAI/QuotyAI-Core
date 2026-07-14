import { injectable } from 'tsyringe';
import { voice } from '@livekit/agents';
import { Room } from 'livekit-client';
import { VoiceLanguage } from '../../../schemas/enums.schema.js';
import { getLogger } from '@logtape/logtape';

const logger = getLogger('rpc-handler');

@injectable()
export class RpcHandler {
  private room?: Room;
  private agentSession?: voice.AgentSession;
  private currentLanguage: VoiceLanguage;
  private onLanguageSwitch?: (fromLanguage: VoiceLanguage, toLanguage: VoiceLanguage) => void;
  private onInterruption?: () => void;

  constructor(
    room?: Room,
    agentSession?: voice.AgentSession,
    currentLanguage: VoiceLanguage = VoiceLanguage.ENGLISH
  ) {
    this.room = room;
    this.agentSession = agentSession;
    this.currentLanguage = currentLanguage;
    this.setupRpcHandlers();
  }

  /**
   * Set up RPC handlers for communication with frontend
   */
  setupRpcHandlers(): void {
    if (!this.room?.localParticipant) {
      logger.warn('Cannot setup RPC handlers: room or local participant not available');
      return;
    }

    const localParticipant = this.room.localParticipant;

    // Register RPC methods that can be called from frontend
    localParticipant.registerRpcMethod('get-agent-status', async (data: any) => {
      logger.debug(`get-agent-status called: ${JSON.stringify(data)}`);

      const status = {
        isActive: true,
        roomName: this.room?.name || '',
        participantCount: this.room?.remoteParticipants?.size || 0,
        currentLanguage: this.currentLanguage,
        timestamp: new Date().toISOString()
      };

      return JSON.stringify(status);
    });

    localParticipant.registerRpcMethod('set-agent-language', async (data: any) => {
      logger.debug(`set-agent-language called: ${JSON.stringify(data)}`);

      if (!data?.language) {
        throw new Error('Language parameter required');
      }

      if (!Object.values(VoiceLanguage).includes(data.language)) {
        throw new Error(`Unsupported language: ${data.language}. Supported languages: ${Object.values(VoiceLanguage).join(', ')}`);
      }

      try {
        // Record language switch in metrics
        const previousLanguage = this.currentLanguage;
        this.currentLanguage = data.language;
        this.onLanguageSwitch?.(previousLanguage, this.currentLanguage);

        logger.info(`Language successfully changed to: ${data.language}`);

        return JSON.stringify({
          success: true,
          language: data.language,
          message: `Language changed to ${data.language}`
        });
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        logger.error(`Failed to change language to ${data.language}: ${errMsg}`);
        throw new Error(`Failed to change language: ${errMsg}`);
      }
    });

    localParticipant.registerRpcMethod('interrupt-agent', async (data: any) => {
      logger.debug(`interrupt-agent called: ${JSON.stringify(data)}`);

      try {
        await this.agentSession?.interrupt();
        // Record interruption in metrics
        this.onInterruption?.();
        logger.info('Agent interruption successful');

        return JSON.stringify({
          success: true,
          message: 'Agent interrupted successfully'
        });
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        logger.error(`Failed to interrupt agent: ${errMsg}`);
        throw new Error(`Failed to interrupt agent: ${errMsg}`);
      }
    });

    localParticipant.registerRpcMethod('get-agent-capabilities', async (data: any) => {
      logger.debug(`get-agent-capabilities called: ${JSON.stringify(data)}`);

      const capabilities = {
        supportsVoice: true,
        supportsText: true,
        supportedLanguages: ['en', 'vi'],
        features: [
          'voice-conversation',
          'real-time-transcription',
          'language-switching',
          'conversation-interruption'
        ]
      };

      return JSON.stringify(capabilities);
    });

    localParticipant.registerRpcMethod('send-text-message', async (data: any) => {
      logger.debug(`send-text-message called: ${JSON.stringify(data)}`);

      if (!data?.message) {
        throw new Error('Message content required');
      }

      try {
        // Generate reply using session.generateReply()
        await this.agentSession?.generateReply(data.message);

        logger.info(`Text message processed successfully: ${data.message.substring(0, 100)}`);

        return JSON.stringify({
          success: true,
          message: 'Text message processed successfully',
          messageId: `msg-${Date.now()}`
        });
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        logger.error(`Failed to process text message: ${errMsg}`);
        throw new Error(`Failed to process text message: ${errMsg}`);
      }
    });

    localParticipant.registerRpcMethod('ping-agent', async (data: any) => {
      logger.debug(`ping-agent called: ${JSON.stringify(data)}`);

      return JSON.stringify({
        pong: true,
        timestamp: new Date().toISOString(),
        agentIdentity: localParticipant.identity,
        roomName: this.room?.name || ''
      });
    });

    logger.info('Agent RPC handlers registered successfully');
  }
}
