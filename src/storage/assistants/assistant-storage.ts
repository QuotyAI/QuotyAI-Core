import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { QuotyAIMongoDb } from '../../config/database.config.js';
import { SalesAssistantConversationStateDoc } from '../../collections/assistants.collections.js';
import type { UnifiedConversationId } from '../../schemas/common.schema.js';

@injectable()
export class AssistantStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  // ── Collection accessors ──────────────────────────────

  private get businessEntityConversationStatesCollection() {
    return this.db.businessEntityConversationStatesCollection;
  }

  // ── Conversation State ────────────────────────────────

  async getSalesAssistantConversationState(
    tenantId: ObjectId,
    conversationId: UnifiedConversationId,
  ): Promise<SalesAssistantConversationStateDoc | null> {
    return this.businessEntityConversationStatesCollection.findOne({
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
    await this.businessEntityConversationStatesCollection.updateOne(
      { _id: documentId },
      updateWithTimestamp,
    );
  }

  async insertConversationState(
    state: SalesAssistantConversationStateDoc,
  ): Promise<ObjectId> {
    const result = await this.businessEntityConversationStatesCollection.insertOne(state);
    return result.insertedId;
  }

}
