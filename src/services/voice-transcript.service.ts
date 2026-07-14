import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { VoiceStorage } from '../storage/voice-storage.js';

export interface TranscriptEntry {
  id: string;
  timestamp: Date;
  speaker: 'caller' | 'agent';
  text: string;
  isPartial?: boolean;
  confidence?: number;
}

@injectable()
export class VoiceTranscriptService {
  constructor(private readonly voiceStorage: VoiceStorage) {}

  async getTranscripts(sessionId: string): Promise<TranscriptEntry[]> {
    const voiceSession = await this.voiceStorage.findSessionById(new ObjectId(sessionId));
    if (!voiceSession) {
      throw new Error(`Voice session not found: ${sessionId}`);
    }
    return (voiceSession as any).transcript || [];
  }

  async addTranscriptEntry(sessionId: string, entry: TranscriptEntry): Promise<void> {
    const found = await this.voiceStorage.addTranscriptEntry(new ObjectId(sessionId), entry);
    if (!found) {
      throw new Error(`Voice session not found: ${sessionId}`);
    }
  }

  async updateTranscriptEntry(sessionId: string, entryId: string, updates: Partial<TranscriptEntry>): Promise<void> {
    const found = await this.voiceStorage.updateTranscriptEntry(new ObjectId(sessionId), entryId, updates as Record<string, unknown>);
    if (!found) {
      throw new Error('Transcript entry not found');
    }
  }

  async getTranscriptsInRange(sessionId: string, startTime: Date, endTime: Date): Promise<TranscriptEntry[]> {
    const voiceSession = await this.voiceStorage.findSessionById(new ObjectId(sessionId));
    if (!(voiceSession as any)?.transcript) {
      return [];
    }
    return (voiceSession as any).transcript.filter((entry: TranscriptEntry) =>
      entry.timestamp >= startTime && entry.timestamp <= endTime
    );
  }

  async clearTranscripts(sessionId: string): Promise<void> {
    const found = await this.voiceStorage.clearTranscripts(new ObjectId(sessionId));
    if (!found) {
      throw new Error(`Voice session not found: ${sessionId}`);
    }
  }

  async getTranscriptSummary(sessionId: string): Promise<{
    totalEntries: number;
    speakerStats: { speaker: string; count: number }[];
    duration: number;
    lastUpdated: Date;
  }> {
    const voiceSession = await this.voiceStorage.findSessionById(new ObjectId(sessionId));
    if (!voiceSession) {
      throw new Error(`Voice session not found: ${sessionId}`);
    }

    const transcripts = (voiceSession as any).transcript || [];

    const speakerStats: { speaker: string; count: number }[] = Object.entries(
      transcripts.reduce((acc: Record<string, number>, entry: TranscriptEntry) => {
        acc[entry.speaker] = (acc[entry.speaker] || 0) + 1;
        return acc;
      }, {} as Record<string, number>)
    ).map(([speaker, count]) => ({ speaker, count: count as number }));

    const timestamps = transcripts.map((t: TranscriptEntry) => t.timestamp.getTime()).sort();
    const duration = timestamps.length > 1
      ? (timestamps[timestamps.length - 1] - timestamps[0]) / 1000
      : 0;

    return {
      totalEntries: transcripts.length,
      speakerStats,
      duration,
      lastUpdated: voiceSession.updatedAt || new Date(),
    };
  }
}
