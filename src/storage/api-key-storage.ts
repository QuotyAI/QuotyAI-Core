import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { QuotyAIMongoDb } from '../config/database.config.js';
import { ApiKeyDoc } from '../collections/api-keys.collections.js';
import { createHash, randomBytes } from 'node:crypto';

// ── Domain Types ─────────────────────────────────────────

export interface ApiKey {
  _id: ObjectId;
  name: string;
  key: string;
  tenantId: ObjectId;
  isActive: boolean;
  createdAt: Date;
  lastUsedAt?: Date;
  expiresAt?: Date;
  deletedAt?: Date;
}

// ── Input Types ──────────────────────────────────────────

export interface CreateApiKeyInput {
  tenantId: ObjectId;
  apiKeyName: string;
  expiresAt?: Date;
}

export interface UpdateApiKeyInput {
  apiKeyId: ObjectId;
  tenantId: ObjectId;
  name?: string;
  isActive?: boolean;
  expiresAt?: Date;
}

export interface DeleteApiKeyInput {
  apiKeyId: ObjectId;
  tenantId: ObjectId;
}

export interface FindApiKeyByIdInput {
  apiKeyId: ObjectId;
  tenantId: ObjectId;
}

// ── Storage ──────────────────────────────────────────────

@injectable()
export class ApiKeyStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  async createApiKey(input: CreateApiKeyInput): Promise<{ rawKey: string; apiKey: ApiKey }> {
    const rawKey = randomBytes(32).toString('hex');
    const hashedKey = createHash('sha256').update(rawKey).digest('hex');
    const now = new Date();
    const doc: ApiKeyDoc = {
      _id: new ObjectId(),
      name: input.apiKeyName,
      key: hashedKey,
      tenantId: input.tenantId,
      isActive: true,
      createdAt: now,
      expiresAt: input.expiresAt,
    };
    await this.db.apiKeyCollection.insertOne(doc);
    return { rawKey, apiKey: this.toDomain(doc) };
  }

  async findApiKeysByTenant(tenantId: ObjectId): Promise<ApiKey[]> {
    const docs = await this.db.apiKeyCollection.find({ tenantId, deletedAt: { $exists: false } }).toArray();
    return docs.map(this.toDomain);
  }

  async findApiKeyById(input: FindApiKeyByIdInput): Promise<ApiKey | null> {
    const doc = await this.db.apiKeyCollection.findOne({
      _id: input.apiKeyId,
      tenantId: input.tenantId,
      deletedAt: { $exists: false },
    });
    return doc ? this.toDomain(doc) : null;
  }

  async updateApiKey(input: UpdateApiKeyInput): Promise<ApiKey | null> {
    const updateFields: Record<string, unknown> = {};
    if (input.name !== undefined) updateFields.name = input.name;
    if (input.isActive !== undefined) updateFields.isActive = input.isActive;
    if (input.expiresAt !== undefined) updateFields.expiresAt = input.expiresAt;
    if (Object.keys(updateFields).length === 0) return null;
    const result = await this.db.apiKeyCollection.findOneAndUpdate(
      { _id: input.apiKeyId, tenantId: input.tenantId, deletedAt: { $exists: false } },
      { $set: updateFields },
      { returnDocument: 'after' },
    );
    return result ? this.toDomain(result) : null;
  }

  async deleteApiKey(input: DeleteApiKeyInput): Promise<boolean> {
    const result = await this.db.apiKeyCollection.updateOne(
      { _id: input.apiKeyId, tenantId: input.tenantId, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async validateApiKey(hashedToken: string): Promise<ApiKey | null> {
    const now = new Date();
    const doc = await this.db.apiKeyCollection.findOne({
      key: hashedToken,
      isActive: true,
      deletedAt: { $exists: false },
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
    });
    if (!doc) return null;
    await this.db.apiKeyCollection.updateOne(
      { _id: doc._id },
      { $set: { lastUsedAt: now } },
    );
    return this.toDomain(doc);
  }

  private toDomain(doc: ApiKeyDoc): ApiKey {
    return {
      _id: doc._id,
      name: doc.name,
      key: doc.key,
      tenantId: doc.tenantId,
      isActive: doc.isActive,
      createdAt: doc.createdAt,
      lastUsedAt: doc.lastUsedAt,
      expiresAt: doc.expiresAt,
      deletedAt: doc.deletedAt,
    };
  }
}
