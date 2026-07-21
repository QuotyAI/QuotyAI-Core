import { injectable } from 'tsyringe';
import { ObjectId, Filter } from 'mongodb';
import { QuotyAIMongoDb } from '../config/database.config.js';
import {
  VoiceInboxDoc,
  VoiceInboxSessionDoc,
} from '../collections/omnichannel.collections.js';
import {
  NativeInboxStatus,
  VoiceCallDirection,
  VoiceCallStatus,
  VoiceProvider,
  VoiceLanguage,
} from '../schemas/enums.schema.js';

export interface CreateVoiceInboxInput {
  tenantId: ObjectId;
  name: string;
  status: NativeInboxStatus;
  voiceSettings?: {
    greetingMessage?: string;
    maxCallDuration?: number;
    enableNoiseCancellation?: boolean;
    voiceProvider?: VoiceProvider;
    voiceProfile?: string;
    enableRecording?: boolean;
    playDialtone?: boolean;
    language?: VoiceLanguage;
  };
  businessEntityId?: ObjectId;
  agentName?: string;
}

export interface CreateVoiceSessionInput {
  tenantId: ObjectId;
  voiceInboxId: ObjectId;
  roomName: string;
  roomSid?: string;
  callDirection: VoiceCallDirection;
  callStatus: VoiceCallStatus;
  participants?: Array<{
    identity: string;
    displayName?: string;
    isAgent?: boolean;
    joinedAt?: Date;
    leftAt?: Date;
  }>;
  conversationId?: ObjectId;
  contactId?: ObjectId;
  businessEntityId?: ObjectId;
  startedAt: Date;
}

@injectable()
export class VoiceStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  // ── Voice Inboxes ─────────────────────────────────────

  async createVoiceInbox(input: CreateVoiceInboxInput): Promise<VoiceInboxDoc> {
    const doc: VoiceInboxDoc = {
      _id: new ObjectId(),
      tenantId: input.tenantId,
      name: input.name,
      status: input.status,
      voiceSettings: input.voiceSettings,
      businessEntityId: input.businessEntityId,
      agentName: input.agentName,
      createdAt: new Date(),
    };
    await this.db.voiceInboxCollection.insertOne(doc);
    return doc;
  }

  async findVoiceInboxById(id: ObjectId): Promise<VoiceInboxDoc | null> {
    return this.db.voiceInboxCollection.findOne({ _id: id, deletedAt: { $exists: false } });
  }

  async findVoiceInboxesByTenant(tenantId: ObjectId): Promise<VoiceInboxDoc[]> {
    return this.db.voiceInboxCollection.find({ tenantId, deletedAt: { $exists: false } }).toArray();
  }

  async updateVoiceInbox(id: ObjectId, updates: Partial<VoiceInboxDoc>): Promise<VoiceInboxDoc | null> {
    return this.db.voiceInboxCollection.findOneAndUpdate(
      { _id: id, deletedAt: { $exists: false } },
      { $set: { ...updates, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
  }

  // ── Voice Sessions ─────────────────────────────────────

  async createSession(input: CreateVoiceSessionInput): Promise<VoiceInboxSessionDoc> {
    const doc: VoiceInboxSessionDoc = {
      _id: new ObjectId(),
      tenantId: input.tenantId,
      voiceInboxId: input.voiceInboxId,
      roomName: input.roomName,
      roomSid: input.roomSid,
      callDirection: input.callDirection,
      callStatus: input.callStatus,
      participants: input.participants,
      conversationId: input.conversationId,
      contactId: input.contactId,
      businessEntityId: input.businessEntityId,
      startedAt: input.startedAt,
      createdAt: new Date(),
    };
    await this.db.voiceInboxSessionCollection.insertOne(doc);
    return doc;
  }

  async findSessionById(id: ObjectId): Promise<VoiceInboxSessionDoc | null> {
    return this.db.voiceInboxSessionCollection.findOne({ _id: id });
  }

  async findSessionsByConversation(conversationId: ObjectId): Promise<VoiceInboxSessionDoc[]> {
    return this.db.voiceInboxSessionCollection
      .find({ conversationId })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async findSessionsByTenant(tenantId: ObjectId, limit: number = 20, skip: number = 0): Promise<VoiceInboxSessionDoc[]> {
    return this.db.voiceInboxSessionCollection
      .find({ tenantId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray();
  }

  async updateSession(id: ObjectId, updates: Partial<VoiceInboxSessionDoc>): Promise<boolean> {
    const result = await this.db.voiceInboxSessionCollection.updateOne(
      { _id: id },
      { $set: { ...updates, updatedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async findSessionByIdAndTenant(sessionId: ObjectId, tenantId: ObjectId): Promise<VoiceInboxSessionDoc | null> {
    return this.db.voiceInboxSessionCollection.findOne({
      _id: sessionId,
      tenantId,
    });
  }

  async addTranscriptEntry(sessionId: ObjectId, entry: { id: string; timestamp: Date; speaker: 'caller' | 'agent'; text: string; isPartial?: boolean; confidence?: number }): Promise<boolean> {
    const result = await this.db.voiceInboxSessionCollection.updateOne(
      { _id: sessionId, deletedAt: { $exists: false } },
      { $push: { transcript: entry }, $set: { updatedAt: new Date() } },
    );
    return result.matchedCount > 0;
  }

  async updateTranscriptEntry(sessionId: ObjectId, entryId: string, updates: Record<string, unknown>): Promise<boolean> {
    const result = await this.db.voiceInboxSessionCollection.updateOne(
      { _id: sessionId, 'transcript.id': entryId, deletedAt: { $exists: false } },
      { $set: { 'transcript.$': updates, updatedAt: new Date() } },
    );
    return result.matchedCount > 0;
  }

  async clearTranscripts(sessionId: ObjectId): Promise<boolean> {
    const result = await this.db.voiceInboxSessionCollection.updateOne(
      { _id: sessionId, deletedAt: { $exists: false } },
      { $unset: { transcript: '' }, $set: { updatedAt: new Date() } },
    );
    return result.matchedCount > 0;
  }
}
