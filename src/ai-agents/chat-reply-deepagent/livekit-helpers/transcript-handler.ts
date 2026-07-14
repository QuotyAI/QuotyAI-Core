import { injectable } from 'tsyringe';
import { Room } from 'livekit-client';
import { TranscriptEntry, VoiceTranscriptService } from '../../../services/voice-transcript.service.js';
import { getLogger } from '@logtape/logtape';

const logger = getLogger('transcript-handler');

@injectable()
export class TranscriptHandler {
  private transcriptService?: VoiceTranscriptService;
  private sessionId?: string;
  private room?: Room;

  constructor(transcriptService?: VoiceTranscriptService, sessionId?: string, room?: Room) {
    this.transcriptService = transcriptService;
    this.sessionId = sessionId;
    this.room = room;
  }

  /**
   * Handle user input transcription events
   */
  async onUserInputTranscribed(text: string, isPartial: boolean = false, confidence?: number): Promise<void> {
    if (!this.sessionId || !this.transcriptService) return;

    try {
      const transcriptEntry: TranscriptEntry = {
        id: `user-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date(),
        speaker: 'caller',
        text,
        isPartial,
        confidence,
      };

      // Store transcript in database
      await this.transcriptService.addTranscriptEntry(this.sessionId, transcriptEntry);

      // Stream to frontend via LiveKit room data message
      await this.emitTranscriptEventToRoom('transcript_added', transcriptEntry);

      logger.info(`User transcript captured and streamed: ${JSON.stringify({sessionId: this.sessionId, text: text.substring(0, 100), isPartial, confidence, entryId: transcriptEntry.id, speaker: transcriptEntry.speaker})}`);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      logger.error(`Failed to handle user transcript: ${JSON.stringify({error: errMsg, sessionId: this.sessionId})}`);
      throw error;
    }
  }

  /**
   * Handle agent speech synthesis (when agent starts speaking)
   */
  async onAgentSpeechStarted(text: string): Promise<void> {
    if (!this.sessionId || !this.transcriptService) return;

    try {
      const transcriptEntry: TranscriptEntry = {
        id: `agent-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date(),
        speaker: 'agent',
        text,
        isPartial: false,
      };

      // Store transcript in database
      await this.transcriptService.addTranscriptEntry(this.sessionId, transcriptEntry);

      // Stream to frontend via LiveKit room data message
      await this.emitTranscriptEventToRoom('transcript_added', transcriptEntry);

      logger.info(`Agent speech captured and streamed: ${JSON.stringify({sessionId: this.sessionId, text: text.substring(0, 100), entryId: transcriptEntry.id, speaker: transcriptEntry.speaker})}`);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      logger.error(`Failed to handle agent speech: ${JSON.stringify({error: errMsg, sessionId: this.sessionId})}`);
      throw error;
    }
  }

  /**
   * Emit transcript event to room via LiveKit data message
   */
  private async emitTranscriptEventToRoom(eventType: string, entry: TranscriptEntry): Promise<void> {
    if (!this.room) {
      logger.warn('Cannot emit transcript event: room not available');
      return;
    }

    try {
      const eventData = {
        type: 'transcript_update',
        sessionId: this.sessionId,
        event: {
          sessionId: this.sessionId,
          entry,
          eventType,
        },
      };

      // Send data message to all participants in the room
      await this.room.localParticipant.publishData(
        new TextEncoder().encode(JSON.stringify(eventData)),
        {
          reliable: true,
          topic: 'transcript-events',
        }
      );

      logger.debug(`Transcript event emitted to room: ${JSON.stringify({eventType, entryId: entry.id, speaker: entry.speaker})}`);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      logger.error(`Failed to emit transcript event to room: ${JSON.stringify({error: errMsg, eventType, entryId: entry.id})}`);
      throw error;
    }
  }

  /**
   * Update dependencies if they change during runtime
   */
  updateDependencies(transcriptService?: VoiceTranscriptService, sessionId?: string, room?: Room): void {
    this.transcriptService = transcriptService;
    this.sessionId = sessionId;
    this.room = room;
  }
}
