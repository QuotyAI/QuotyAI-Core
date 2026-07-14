import { injectable } from 'tsyringe';
import { ObjectId, Filter } from 'mongodb';
import { QuotyAIMongoDb } from '../../config/database.config.js';
import {
  SalesAssistantDoc,
  SalesAssistantConversationStateDoc,
  SalesAssistantQuickConfigDoc,
} from '../../collections/assistants.collections.js';
import { SalesBusinessAssistant } from '../../schemas/assistants/sales-assistants.schema.js';
import type { UnifiedConversationId } from '../../schemas/common.schema.js';

@injectable()
export class AssistantStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  // ── Collection accessors ──────────────────────────────

  private get salesAssistantsCollection() {
    return this.db.salesAssistantsCollection;
  }

  private get salesAssistantConversationStatesCollection() {
    return this.db.salesAssistantConversationStatesCollection;
  }

  // ── Helpers ───────────────────────────────────────────

  private get activeAssistantsFilter() {
    return { deletedAt: { $exists: false } } as const;
  }

  // ── Sales Assistants ──────────────────────────────────

  async findAllSalesAssistantsByTenant(tenantId: ObjectId): Promise<SalesBusinessAssistant[]> {
    return this.salesAssistantsCollection
      .find({
        tenantId: new ObjectId(tenantId),
        ...this.activeAssistantsFilter,
      })
      .toArray();
  }

  async findSalesAssistantById(
    tenantId: ObjectId,
    salesAssistantId: ObjectId,
  ): Promise<SalesBusinessAssistant | null> {
    return this.salesAssistantsCollection.findOne({
      _id: salesAssistantId,
      tenantId,
      ...this.activeAssistantsFilter,
    });
  }

  async findSalesAssistantByBusinessEntityId(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
  ): Promise<SalesBusinessAssistant | null> {
    return this.salesAssistantsCollection.findOne({
      businessEntityId,
      tenantId,
      ...this.activeAssistantsFilter,
    });
  }

  async findMostRecentActiveAssistantForBusinessEntity(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
  ): Promise<SalesBusinessAssistant | null> {
    return this.salesAssistantsCollection.findOne(
      {
        businessEntityId,
        tenantId,
        isActive: true,
        ...this.activeAssistantsFilter,
      },
      { sort: { updatedAt: -1, createdAt: -1 } },
    );
  }

  async findSalesAssistantsByIdsAndBusinessEntity(
    tenantId: ObjectId,
    salesAssistantIds: string[],
    businessEntityId: string,
  ): Promise<SalesBusinessAssistant[]> {
    const objectIds = salesAssistantIds.map((id) => new ObjectId(id));
    return this.salesAssistantsCollection
      .find({
        _id: { $in: objectIds },
        businessEntityId: new ObjectId(businessEntityId),
        tenantId: new ObjectId(tenantId),
        ...this.activeAssistantsFilter,
      })
      .toArray();
  }

  async saveSalesAssistant(salesAssistant: SalesAssistantDoc): Promise<void> {
    await this.salesAssistantsCollection.insertOne(salesAssistant);
  }

  async updateSalesAssistantName(
    tenantId: ObjectId,
    salesAssistantId: string,
    name: string,
  ): Promise<SalesBusinessAssistant | null> {
    return this.salesAssistantsCollection.findOneAndUpdate(
      { _id: new ObjectId(salesAssistantId), tenantId: new ObjectId(tenantId), ...this.activeAssistantsFilter },
      { $set: { name, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
  }

  async updateSalesAssistantUserConfig(
    tenantId: ObjectId,
    salesAssistantId: string,
    quickConfig: SalesAssistantQuickConfigDoc,
  ): Promise<SalesBusinessAssistant | null> {
    return this.salesAssistantsCollection.findOneAndUpdate(
      { _id: new ObjectId(salesAssistantId), tenantId: new ObjectId(tenantId), ...this.activeAssistantsFilter },
      { $set: { quickConfig, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
  }

  async toggleSalesAssistantIsActive(
    tenantId: ObjectId,
    salesAssistantId: ObjectId,
    isActive: boolean,
  ): Promise<SalesBusinessAssistant | null> {
    return this.salesAssistantsCollection.findOneAndUpdate(
      { _id: salesAssistantId, tenantId, ...this.activeAssistantsFilter },
      { $set: { isActive, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
  }

  async cloneSalesAssistant(
    tenantId: ObjectId,
    salesAssistantId: ObjectId,
    clonedName?: string,
  ): Promise<SalesBusinessAssistant | null> {
    const source = await this.findSalesAssistantById(tenantId, salesAssistantId);
    if (!source) return null;

    const now = new Date();
    const clone: SalesAssistantDoc = {
      _id: new ObjectId(),
      tenantId,
      businessEntityId: new ObjectId(source.businessEntityId.toString()),
      name: clonedName || `Copy of ${source.name}`,
      description: source.description,
      codeBaseEnvironment: source.codeBaseEnvironment,
      quickConfig: source.quickConfig,
      isActive: true,
      createdAt: now,
    };

    await this.saveSalesAssistant(clone);
    return this.findSalesAssistantById(tenantId, clone._id);
  }

  // ── Conversation State ────────────────────────────────

  async getSalesAssistantConversationState(
    tenantId: ObjectId,
    conversationId: UnifiedConversationId,
  ): Promise<SalesAssistantConversationStateDoc | null> {
    return this.salesAssistantConversationStatesCollection.findOne({
      tenantId: new ObjectId(tenantId),
      conversationId,
    });
  }

  async updateSalesAssistantConversationState(
    documentId: ObjectId,
    update: Record<string, unknown>,
  ): Promise<void> {
    const updateWithTimestamp = {
      ...update,
      $set: { ...(update.$set as Record<string, unknown> | undefined), updatedAt: new Date() },
    };
    await this.salesAssistantConversationStatesCollection.updateOne(
      { _id: documentId },
      updateWithTimestamp,
    );
  }

  async insertConversationState(
    state: SalesAssistantConversationStateDoc,
  ): Promise<ObjectId> {
    const result = await this.salesAssistantConversationStatesCollection.insertOne(state);
    return result.insertedId;
  }

}
