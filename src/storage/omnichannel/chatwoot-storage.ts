import { injectable } from 'tsyringe';
import { ObjectId, Filter } from 'mongodb';
import { QuotyAIMongoDb } from '../../config/database.config.js';
import {
  ChatwootInboxBridgeDoc,
  ExternalChatwootAccountDoc,
  ExternalChatwootReviewedConversationDoc,
} from '../../collections/omnichannel.collections.js';
import { AssistantRole } from '../../schemas/enums.schema.js';

export interface CreateExternalAccountInput {
  tenantId: ObjectId;
  name: string;
  host: string;
  accountId: number;
  userAdminAccessToken: string;
}

export interface CreateInboxBridgeInput {
  tenantId: ObjectId;
  name: string;
  isActive: boolean;
  parentExternalAccountId?: ObjectId;
  chatwootHost?: string;
  chatwootUserAdminToken?: string;
  chatwootAccountId?: number;
  chatwootAgentBotId?: number;
  chatwootAgentBotAccessToken?: string;
  createdChatwootInboxId?: number;
  latestConnectedChatwootInboxId?: number;
  apiKeyId: ObjectId;
  assistantRole?: AssistantRole;
  businessEntityId?: ObjectId;
  environmentName?: string;
  managementUrl?: string;
  messengerUrl?: string;
}

export interface CreateReviewedConversationInput {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  accountId: string;
  inboxId: number;
  conversationId: number;
  reviewerNotes?: string;
  reviewerId?: string;
}

@injectable()
export class ChatwootStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  // ── External Chatwoot Accounts ─────────────────────────

  async createExternalAccount(input: CreateExternalAccountInput): Promise<ExternalChatwootAccountDoc> {
    const doc: ExternalChatwootAccountDoc = {
      _id: new ObjectId(),
      tenantId: input.tenantId,
      name: input.name,
      host: input.host,
      accountId: input.accountId,
      userAdminAccessToken: input.userAdminAccessToken,
      createdAt: new Date(),
    };
    await this.db.externalChatwootAccountsCollection.insertOne(doc);
    return doc;
  }

  async findExternalAccountById(id: ObjectId): Promise<ExternalChatwootAccountDoc | null> {
    return this.db.externalChatwootAccountsCollection.findOne({ _id: id, deletedAt: { $exists: false } });
  }

  async findExternalAccountByParentId(parentId: ObjectId): Promise<ExternalChatwootAccountDoc | null> {
    return this.db.externalChatwootAccountsCollection.findOne({
      _id: parentId,
      deletedAt: { $exists: false },
    });
  }

  async findExternalAccountByTenant(tenantId: ObjectId): Promise<ExternalChatwootAccountDoc | null> {
    return this.db.externalChatwootAccountsCollection.findOne({ tenantId, deletedAt: { $exists: false } });
  }

  async findAllExternalAccountsByTenant(tenantId: ObjectId): Promise<ExternalChatwootAccountDoc[]> {
    return this.db.externalChatwootAccountsCollection.find({ tenantId, deletedAt: { $exists: false } }).toArray();
  }

  async updateExternalAccount(id: ObjectId, updates: Partial<ExternalChatwootAccountDoc>): Promise<ExternalChatwootAccountDoc | null> {
    return this.db.externalChatwootAccountsCollection.findOneAndUpdate(
      { _id: id, deletedAt: { $exists: false } },
      { $set: { ...updates, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
  }

  // ── Chatwoot Inbox Bridges ────────────────────────────

  async createInboxBridge(input: CreateInboxBridgeInput): Promise<ChatwootInboxBridgeDoc> {
    const doc: ChatwootInboxBridgeDoc = {
      _id: new ObjectId(),
      tenantId: input.tenantId,
      name: input.name,
      isActive: input.isActive,
      parentExternalAccountId: input.parentExternalAccountId,
      chatwootHost: input.chatwootHost,
      chatwootUserAdminToken: input.chatwootUserAdminToken,
      chatwootAccountId: input.chatwootAccountId,
      chatwootAgentBotId: input.chatwootAgentBotId,
      chatwootAgentBotAccessToken: input.chatwootAgentBotAccessToken,
      createdChatwootInboxId: input.createdChatwootInboxId,
      latestConnectedChatwootInboxId: input.latestConnectedChatwootInboxId,
      apiKeyId: input.apiKeyId,
      assistantRole: input.assistantRole,
      businessEntityId: input.businessEntityId,
      environmentName: input.environmentName,
      managementUrl: input.managementUrl,
      messengerUrl: input.messengerUrl,
      createdAt: new Date(),
    };
    await this.db.chatwootInboxBridgesCollection.insertOne(doc);
    return doc;
  }

  async findInboxBridgeById(id: ObjectId): Promise<ChatwootInboxBridgeDoc | null> {
    return this.db.chatwootInboxBridgesCollection.findOne({ _id: id, deletedAt: { $exists: false } });
  }

  async findInboxBridgeByTenant(tenantId: ObjectId): Promise<ChatwootInboxBridgeDoc | null> {
    return this.db.chatwootInboxBridgesCollection.findOne({ tenantId, deletedAt: { $exists: false } });
  }

  async findInboxBridgeByInboxId(inboxId: number): Promise<ChatwootInboxBridgeDoc | null> {
    return this.db.chatwootInboxBridgesCollection.findOne({
      createdChatwootInboxId: inboxId,
      deletedAt: { $exists: false },
    });
  }

  async findInboxBridgeByApiKeyId(apiKeyId: ObjectId): Promise<ChatwootInboxBridgeDoc | null> {
    return this.db.chatwootInboxBridgesCollection.findOne({
      apiKeyId,
      deletedAt: { $exists: false },
    });
  }

  async findInboxBridgesByTenant(tenantId: ObjectId): Promise<ChatwootInboxBridgeDoc[]> {
    return this.db.chatwootInboxBridgesCollection
      .find({ tenantId, deletedAt: { $exists: false } })
      .toArray();
  }

  async updateInboxBridge(id: ObjectId, updates: Partial<ChatwootInboxBridgeDoc>): Promise<ChatwootInboxBridgeDoc | null> {
    return this.db.chatwootInboxBridgesCollection.findOneAndUpdate(
      { _id: id, deletedAt: { $exists: false } },
      { $set: { ...updates, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
  }

  // ── Reviewed Conversations ─────────────────────────────

  async createReviewedConversation(input: CreateReviewedConversationInput): Promise<ExternalChatwootReviewedConversationDoc> {
    const now = new Date();
    const doc: ExternalChatwootReviewedConversationDoc = {
      _id: new ObjectId(),
      tenantId: input.tenantId,
      businessEntityId: input.businessEntityId,
      accountId: input.accountId,
      inboxId: input.inboxId,
      conversationId: input.conversationId,
      reviewerNotes: input.reviewerNotes,
      reviewerId: input.reviewerId,
      reviewedAt: now,
      createdAt: now,
    };
    await this.db.externalChatwootReviewedConversationsCollection.insertOne(doc);
    return doc;
  }

  async findReviewedConversationsByTenant(tenantId: ObjectId): Promise<ExternalChatwootReviewedConversationDoc[]> {
    return this.db.externalChatwootReviewedConversationsCollection
      .find({ tenantId, deletedAt: { $exists: false } })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async findReviewedConversationById(id: ObjectId): Promise<ExternalChatwootReviewedConversationDoc | null> {
    return this.db.externalChatwootReviewedConversationsCollection.findOne({ _id: id, deletedAt: { $exists: false } });
  }

  async findReviewedConversationByUniqueKey(tenantId: ObjectId, accountId: string, inboxId: number, conversationId: number): Promise<ExternalChatwootReviewedConversationDoc | null> {
    return this.db.externalChatwootReviewedConversationsCollection.findOne({
      tenantId,
      accountId,
      inboxId,
      conversationId,
      deletedAt: { $exists: false },
    });
  }

  async findInboxBridgesByBusinessEntityId(businessEntityId: ObjectId, tenantId: ObjectId): Promise<ChatwootInboxBridgeDoc[]> {
    return this.db.chatwootInboxBridgesCollection
      .find({ businessEntityId, tenantId, deletedAt: { $exists: false } })
      .toArray();
  }

  async findInboxBridgeByBusinessEntityId(businessEntityId: ObjectId, tenantId: ObjectId): Promise<ChatwootInboxBridgeDoc | null> {
    return this.db.chatwootInboxBridgesCollection.findOne({
      businessEntityId,
      tenantId,
      deletedAt: { $exists: false },
    });
  }

  async aggregateReviewedConversations(pipeline: object[]): Promise<any[]> {
    return this.db.externalChatwootReviewedConversationsCollection.aggregate(pipeline).toArray();
  }

  async findInboxBridgesByTenantActive(tenantId: ObjectId): Promise<ChatwootInboxBridgeDoc[]> {
    return this.db.chatwootInboxBridgesCollection
      .find({ tenantId, isActive: true, deletedAt: { $exists: false } })
      .toArray();
  }
}
