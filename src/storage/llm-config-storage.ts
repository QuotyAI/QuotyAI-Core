import { injectable } from 'tsyringe';
import { ObjectId, Filter } from 'mongodb';
import { QuotyAIMongoDb } from '../config/database.config.js';
import { LlmProviderCredentialDoc, LlmModelConfigDoc, LlmConfigOverrideDoc, LlmSelectionStrategy } from '../collections/byok.collections.js';
import { LLMProvider, LLMProcessType, LLMOverrideLevel, LLMAgentId } from '../schemas/enums.schema.js';

// ── Domain Types ─────────────────────────────────────────

export interface LlmCredential {
  _id: ObjectId;
  tenantId: ObjectId;
  name: string;
  provider: LLMProvider;
  apiKeyMasked: string;
  baseUrl?: string;
  additionalConfig?: Record<string, unknown>;
  createdAt: Date;
  deletedAt?: Date;
}

export interface LlmModelConfig {
  _id: ObjectId;
  tenantId: ObjectId;
  name: string;
  llmProviderCredentialId: ObjectId;
  model: string;
  temperature?: number;
  maxTokens?: number;
  additionalModelConfig?: Record<string, unknown>;
  isActive: boolean;
  createdAt: Date;
  deletedAt?: Date;
}

export interface LlmConfigOverride {
  _id: ObjectId;
  tenantId: ObjectId;
  processType: LLMProcessType;
  level: LLMOverrideLevel;
  llmModelConfigIds: ObjectId[];
  selectionStrategy: LlmSelectionStrategy;
  agentId?: string;
  assistantId?: ObjectId;
  conversationId?: string;
  inboxId?: string;
  businessEntityId?: ObjectId;
  createdAt: Date;
}

// ── Input Types ──────────────────────────────────────────

export interface CreateProviderCredentialInput {
  tenantId: ObjectId;
  name: string;
  provider: LLMProvider;
  apiKey: string;
  baseUrl?: string;
  additionalConfig?: Record<string, unknown>;
}

export interface UpdateProviderCredentialInput {
  tenantId: ObjectId;
  credentialId: ObjectId;
  name?: string;
  provider?: LLMProvider;
  apiKey?: string;
  baseUrl?: string;
  additionalConfig?: Record<string, unknown>;
}

export interface DeleteProviderCredentialInput {
  tenantId: ObjectId;
  credentialId: ObjectId;
}

export interface CreateModelConfigInput {
  tenantId: ObjectId;
  name: string;
  llmProviderCredentialId: ObjectId;
  model: string;
  temperature?: number;
  maxTokens?: number;
  additionalModelConfig?: Record<string, unknown>;
  isActive?: boolean;
}

export interface UpdateModelConfigInput {
  tenantId: ObjectId;
  configId: ObjectId;
  name?: string;
  llmProviderCredentialId?: ObjectId;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  additionalModelConfig?: Record<string, unknown>;
  isActive?: boolean;
}

export interface DeleteModelConfigInput {
  tenantId: ObjectId;
  configId: ObjectId;
}

export interface CreateOverrideInput {
  tenantId: ObjectId;
  processType: LLMProcessType;
  level: LLMOverrideLevel;
  llmModelConfigIds: ObjectId[];
  selectionStrategy: LlmSelectionStrategy;
  agentId?: string;
  assistantId?: ObjectId;
  conversationId?: string;
  inboxId?: string;
  businessEntityId?: ObjectId;
}

export interface UpdateOverrideInput {
  overrideId: ObjectId;
  processType?: LLMProcessType;
  level?: LLMOverrideLevel;
  llmModelConfigIds?: ObjectId[];
  selectionStrategy?: LlmSelectionStrategy;
  agentId?: string;
  assistantId?: ObjectId;
  conversationId?: string;
  inboxId?: string;
  businessEntityId?: ObjectId;
}

export interface DeleteOverrideInput {
  overrideId: ObjectId;
}

export interface FindOverridesByFilterInput {
  tenantId?: ObjectId;
  processType?: LLMProcessType;
  agentId?: LLMAgentId;
  level?: LLMOverrideLevel;
  assistantId?: ObjectId;
  conversationId?: string;
  inboxId?: string;
  businessEntityId?: ObjectId;
}

// ── Storage ──────────────────────────────────────────────

@injectable()
export class LlmConfigStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  // ── Provider Credentials ──────────────────────────────

  async createProviderCredential(input: CreateProviderCredentialInput): Promise<LlmCredential> {
    const doc: LlmProviderCredentialDoc = {
      _id: new ObjectId(),
      tenantId: input.tenantId,
      name: input.name,
      provider: input.provider,
      apiKey: input.apiKey,
      baseUrl: input.baseUrl,
      additionalConfig: input.additionalConfig,
      createdAt: new Date(),
    };
    await this.db.llmProviderCredentialsCollection.insertOne(doc);
    return this.toCredentialDomain(doc);
  }

  async findAllProviderCredentials(tenantId: ObjectId): Promise<LlmCredential[]> {
    const docs = await this.db.llmProviderCredentialsCollection.find({
      tenantId,
      deletedAt: { $exists: false },
    }).toArray();
    return docs.map(this.toCredentialDomain);
  }

  async findOneProviderCredential(tenantId: ObjectId, credentialId: ObjectId): Promise<LlmCredential | null> {
    const doc = await this.db.llmProviderCredentialsCollection.findOne({
      _id: credentialId,
      tenantId,
      deletedAt: { $exists: false },
    });
    return doc ? this.toCredentialDomain(doc) : null;
  }

  async updateProviderCredential(input: UpdateProviderCredentialInput): Promise<LlmCredential | null> {
    const updateFields: Record<string, unknown> = {};
    if (input.name !== undefined) updateFields.name = input.name;
    if (input.provider !== undefined) updateFields.provider = input.provider;
    if (input.apiKey !== undefined) updateFields.apiKey = input.apiKey;
    if (input.baseUrl !== undefined) updateFields.baseUrl = input.baseUrl;
    if (Object.keys(updateFields).length === 0) return null;
    const result = await this.db.llmProviderCredentialsCollection.findOneAndUpdate(
      { _id: input.credentialId, tenantId: input.tenantId, deletedAt: { $exists: false } },
      { $set: updateFields },
      { returnDocument: 'after' },
    );
    return result ? this.toCredentialDomain(result) : null;
  }

  async deleteProviderCredential(input: DeleteProviderCredentialInput): Promise<boolean> {
    const result = await this.db.llmProviderCredentialsCollection.updateOne(
      { _id: input.credentialId, tenantId: input.tenantId, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  // ── Model Configs ─────────────────────────────────────

  async createModelConfig(input: CreateModelConfigInput): Promise<LlmModelConfig> {
    const doc: LlmModelConfigDoc = {
      _id: new ObjectId(),
      tenantId: input.tenantId,
      name: input.name,
      llmProviderCredentialId: input.llmProviderCredentialId,
      model: input.model,
      temperature: input.temperature,
      maxTokens: input.maxTokens,
      additionalModelConfig: input.additionalModelConfig,
      isActive: input.isActive ?? true,
      createdAt: new Date(),
    };
    await this.db.llmModelConfigsCollection.insertOne(doc);
    return this.toModelConfigDomain(doc);
  }

  async findAllModelConfigs(tenantId: ObjectId): Promise<LlmModelConfig[]> {
    const docs = await this.db.llmModelConfigsCollection.find({
      tenantId,
      deletedAt: { $exists: false },
    }).toArray();
    return docs.map(this.toModelConfigDomain);
  }

  async findOneModelConfig(tenantId: ObjectId, configId: ObjectId): Promise<LlmModelConfig | null> {
    const doc = await this.db.llmModelConfigsCollection.findOne({
      _id: configId,
      tenantId,
      deletedAt: { $exists: false },
    });
    return doc ? this.toModelConfigDomain(doc) : null;
  }

  async updateModelConfig(input: UpdateModelConfigInput): Promise<LlmModelConfig | null> {
    const updateFields: Record<string, unknown> = {};
    if (input.name !== undefined) updateFields.name = input.name;
    if (input.llmProviderCredentialId !== undefined) updateFields.llmProviderCredentialId = input.llmProviderCredentialId;
    if (input.model !== undefined) updateFields.model = input.model;
    if (input.temperature !== undefined) updateFields.temperature = input.temperature;
    if (input.maxTokens !== undefined) updateFields.maxTokens = input.maxTokens;
    if (input.isActive !== undefined) updateFields.isActive = input.isActive;
    if (Object.keys(updateFields).length === 0) return null;
    const result = await this.db.llmModelConfigsCollection.findOneAndUpdate(
      { _id: input.configId, tenantId: input.tenantId, deletedAt: { $exists: false } },
      { $set: updateFields },
      { returnDocument: 'after' },
    );
    return result ? this.toModelConfigDomain(result) : null;
  }

  async deleteModelConfig(input: DeleteModelConfigInput): Promise<boolean> {
    const result = await this.db.llmModelConfigsCollection.updateOne(
      { _id: input.configId, tenantId: input.tenantId, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  // ── Config Overrides ──────────────────────────────────

  async createOverride(input: CreateOverrideInput): Promise<LlmConfigOverride> {
    const doc: LlmConfigOverrideDoc = {
      _id: new ObjectId(),
      tenantId: input.tenantId,
      processType: input.processType,
      level: input.level,
      llmModelConfigIds: input.llmModelConfigIds,
      selectionStrategy: input.selectionStrategy,
      agentId: input.agentId,
      assistantId: input.assistantId,
      conversationId: input.conversationId,
      inboxId: input.inboxId,
      businessEntityId: input.businessEntityId,
      createdAt: new Date(),
    };
    await this.db.llmConfigOverridesCollection.insertOne(doc);
    return this.toOverrideDomain(doc);
  }

  async findOverridesByFilter(filter: FindOverridesByFilterInput): Promise<LlmConfigOverride[]> {
    const query: Filter<LlmConfigOverrideDoc> = {};
    if (filter.tenantId) query.tenantId = filter.tenantId;
    if (filter.processType) query.processType = filter.processType;
    if (filter.level) query.level = filter.level;
    if (filter.assistantId) query.assistantId = filter.assistantId;
    if (filter.conversationId) query.conversationId = filter.conversationId;
    if (filter.inboxId) query.inboxId = filter.inboxId;
    if (filter.businessEntityId) query.businessEntityId = filter.businessEntityId;
    const docs = await this.db.llmConfigOverridesCollection.find(query).toArray();
    return docs.map(this.toOverrideDomain);
  }

  async findOneOverride(overrideId: ObjectId): Promise<LlmConfigOverride | null> {
    const doc = await this.db.llmConfigOverridesCollection.findOne({ _id: overrideId });
    return doc ? this.toOverrideDomain(doc) : null;
  }

  async updateOverride(input: UpdateOverrideInput): Promise<LlmConfigOverride | null> {
    const updateFields: Record<string, unknown> = {};
    if (input.processType !== undefined) updateFields.processType = input.processType;
    if (input.level !== undefined) updateFields.level = input.level;
    if (input.llmModelConfigIds !== undefined) updateFields.llmModelConfigIds = input.llmModelConfigIds;
    if (input.selectionStrategy !== undefined) updateFields.selectionStrategy = input.selectionStrategy;
    if (input.agentId !== undefined) updateFields.agentId = input.agentId;
    if (input.assistantId !== undefined) updateFields.assistantId = input.assistantId;
    if (input.conversationId !== undefined) updateFields.conversationId = input.conversationId;
    if (input.inboxId !== undefined) updateFields.inboxId = input.inboxId;
    if (input.businessEntityId !== undefined) updateFields.businessEntityId = input.businessEntityId;
    if (Object.keys(updateFields).length === 0) return null;
    const result = await this.db.llmConfigOverridesCollection.findOneAndUpdate(
      { _id: input.overrideId },
      { $set: updateFields },
      { returnDocument: 'after' },
    );
    return result ? this.toOverrideDomain(result) : null;
  }

  async deleteOverride(input: DeleteOverrideInput): Promise<boolean> {
    const result = await this.db.llmConfigOverridesCollection.deleteOne({ _id: input.overrideId });
    return result.deletedCount > 0;
  }

  // ── Raw Access (for LLM config resolution) ────────────

  async getRawProviderCredentialById(credentialId: ObjectId): Promise<LlmProviderCredentialDoc | null> {
    return this.db.llmProviderCredentialsCollection.findOne({ _id: credentialId });
  }

  async getRawModelConfigById(configId: ObjectId): Promise<LlmModelConfigDoc | null> {
    return this.db.llmModelConfigsCollection.findOne({ _id: configId });
  }

  // ── Domain Mappers ────────────────────────────────────

  private toCredentialDomain(doc: LlmProviderCredentialDoc): LlmCredential {
    return {
      _id: doc._id,
      tenantId: doc.tenantId,
      name: doc.name,
      provider: doc.provider,
      apiKeyMasked: doc.apiKey ? doc.apiKey.substring(0, 4) + '****' : '****',
      baseUrl: doc.baseUrl,
      additionalConfig: doc.additionalConfig,
      createdAt: doc.createdAt,
      deletedAt: doc.deletedAt,
    };
  }

  private toModelConfigDomain(doc: LlmModelConfigDoc): LlmModelConfig {
    return {
      _id: doc._id,
      tenantId: doc.tenantId,
      name: doc.name,
      llmProviderCredentialId: doc.llmProviderCredentialId,
      model: doc.model,
      temperature: doc.temperature,
      maxTokens: doc.maxTokens,
      additionalModelConfig: doc.additionalModelConfig,
      isActive: doc.isActive,
      createdAt: doc.createdAt,
      deletedAt: doc.deletedAt,
    };
  }

  private toOverrideDomain(doc: LlmConfigOverrideDoc): LlmConfigOverride {
    return {
      _id: doc._id,
      tenantId: doc.tenantId,
      processType: doc.processType,
      level: doc.level,
      llmModelConfigIds: doc.llmModelConfigIds,
      selectionStrategy: doc.selectionStrategy,
      agentId: doc.agentId,
      assistantId: doc.assistantId,
      conversationId: doc.conversationId,
      inboxId: doc.inboxId,
      businessEntityId: doc.businessEntityId,
      createdAt: doc.createdAt,
    };
  }
}
