import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { AssistantStorage } from '../../storage/assistants/assistant-storage.js';
import { SalesAssistantConversationStateDoc } from '../../collections/assistants.collections.js';
import { QuoteResult } from '../../collections/common.collections.js';
import { UnifiedConversationId } from '../../schemas/common.schema.js';

@injectable()
export class SalesAssistantConversationStateService {
  private readonly logger = getLogger(SalesAssistantConversationStateService.name);

  constructor(
    private readonly assistantStorage: AssistantStorage
  ) { }

  async getOrCreateConversationState(
    tenantId: ObjectId,
    conversationId: UnifiedConversationId,
  ): Promise<SalesAssistantConversationStateDoc> {
    const existingState = await this.assistantStorage.getSalesAssistantConversationState(tenantId, conversationId);

    if (existingState) {
      // Update last activity
      await this.assistantStorage.updateSalesAssistantConversationState(
        existingState._id,
        { $set: {} }
      );
      return {
        ...existingState,
        updatedAt: new Date(),
      };
    }

    // Create new conversation state
    const newState: SalesAssistantConversationStateDoc = {
      _id: new ObjectId(),
      tenantId: new ObjectId(tenantId),
      conversationId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    newState._id = await this.assistantStorage.insertConversationState(newState);

    this.logger.info(`Created new conversation state for ${conversationId}`);
    return newState;
  }

  async updateQuotation(
    tenantId: ObjectId,
    conversationId: UnifiedConversationId,
    quotation: QuoteResult,
  ): Promise<void> {
    const state = await this.getOrCreateConversationState(tenantId, conversationId);

    await this.assistantStorage.updateSalesAssistantConversationState(
      state._id,
      { $set: { latestQuoteResult: quotation } }
    );

    this.logger.info(`Updated quotation for conversation ${conversationId}`);
  }

  async updateLatestCustomerOrderInputParameters(
    tenantId: ObjectId,
    conversationId: UnifiedConversationId,
    parameters: Record<string, unknown>,
  ): Promise<void> {
    const state = await this.getOrCreateConversationState(tenantId, conversationId);

    await this.assistantStorage.updateSalesAssistantConversationState(
      state._id,
      { $set: { latestCustomerOrderInputParameters: parameters } }
    );

    this.logger.info(`Updated pricing parameters for conversation ${conversationId}`);
  }

  async addSentAttachmentId(
    tenantId: ObjectId,
    conversationId: UnifiedConversationId,
    sentAttachmentsInstructionId: string,
  ): Promise<void> {
    const state = await this.getOrCreateConversationState(tenantId, conversationId);

    await this.assistantStorage.updateSalesAssistantConversationState(
      state._id,
      {
        $addToSet: {
          sentAttachmentIds: { sentAttachmentsInstructionId },
        },
      }
    );

    this.logger.info(`Updated sent attachment IDs for conversation ${conversationId}`);
  }
}
