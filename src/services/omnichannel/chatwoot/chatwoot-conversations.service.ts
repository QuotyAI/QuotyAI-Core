import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { Conversation, conversationList, listAllMessages, Message } from '../../../chatwoot/client/index.js';
import { ExternalChatwootService } from './external-chatwoot.service.js';
import { ObjectId } from 'mongodb';
import { CreateReviewedConversationDto, ReviewedConversationSearchDto } from '../../../schemas/omnichannel/chatwoot.schema.js';
import { ChatwootStorage } from '../../../storage/omnichannel/chatwoot-storage.js';

@injectable()
export class ChatwootConversationsService {
  private readonly logger = getLogger(ChatwootConversationsService.name);

  constructor(
    private readonly chatwootStorage: ChatwootStorage,
    private readonly externalChatwootService: ExternalChatwootService
  ) { }

  /**
   * Get conversations for external Chatwoot account
   */
  async getExternalConversations(externalAccountId: string, tenantId: ObjectId, query: Record<string, unknown>): Promise<Conversation[]> {
    try {
      const fullAccount = await this.externalChatwootService.getFullExternalChatwootAccountById(externalAccountId, tenantId);
      if (!fullAccount) {
        throw new Error(`External Chatwoot account with ID ${externalAccountId} not found`);
      }
      const response = await conversationList({
        baseUrl: fullAccount.host,
        headers: {
          'api_access_token': fullAccount.userAdminAccessToken!,
          'Content-Type': 'application/json'
        },
        path: {
          account_id: fullAccount.accountId
        },
        query: query
      });

      this.logger.debug(`Successfully proxied external conversations for account ${externalAccountId}`);
      return response.data?.data?.payload || [];

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to proxy external conversations for account {*}', { externalAccountId, error: message, stack });
      throw error;
    }
  }

  /**
   * Get messages for external Chatwoot account
   */
  async getExternalMessages(externalAccountId: string, tenantId: ObjectId, chatwootConversationId: number): Promise<Message[]> {
    try {
      // Get full account data including token
      const fullAccount = await this.externalChatwootService.getFullExternalChatwootAccountById(externalAccountId, tenantId);
      if (!fullAccount) {
        throw new Error(`External Chatwoot account with ID ${externalAccountId} not found`);
      }
      const host = fullAccount.host;
      const token = fullAccount.userAdminAccessToken!;
      const accountIdNum = fullAccount.accountId;

      this.logger.debug(`Proxying external messages request for account ${externalAccountId}, conversation ${chatwootConversationId}`);

      const response = await listAllMessages({
        baseUrl: host,
        headers: {
          'api_access_token': token,
          'Content-Type': 'application/json'
        },
        path: {
          account_id: accountIdNum,
          conversation_id: chatwootConversationId
        }
      });

      this.logger.debug(`Successfully proxied external messages for account ${externalAccountId}, conversation ${chatwootConversationId}`);
      return response.data?.payload || [];

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to proxy external messages for account, conversation {*}', { externalAccountId, chatwootConversationId, error: message, stack });
      throw error;
    }
  }
  
  /**
   * Marks a conversation as reviewed
   */
  async markConversationAsReviewed(dto: CreateReviewedConversationDto, tenantId: ObjectId, reviewerId?: string): Promise<Record<string, unknown>> {
    try {
      // Check if conversation is already reviewed
      const existingReview = await this.chatwootStorage.findReviewedConversationByUniqueKey(
        tenantId,
        dto.accountId,
        dto.inboxId,
        dto.conversationId,
      );

      if (existingReview) {
        throw new Error(`Conversation ${dto.conversationId} is already reviewed`);
      }

      const created = await this.chatwootStorage.createReviewedConversation({
        tenantId,
        businessEntityId: new ObjectId(dto.businessEntityId),
        accountId: dto.accountId,
        inboxId: dto.inboxId,
        conversationId: dto.conversationId,
        reviewerNotes: dto.reviewerNotes,
        reviewerId,
      });

      this.logger.info(`Marked conversation ${dto.conversationId} as reviewed for tenant ${tenantId}`);

      return created as unknown as Record<string, unknown>;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to mark conversation as reviewed for tenant {*}', { tenantId, error: message, stack });
      throw error;
    }
  }

  /**
   * Gets reviewed conversations by tenant with optional filters
   */
  async getReviewedConversationsByTenant(tenantId: ObjectId, searchDto: ReviewedConversationSearchDto): Promise<Record<string, unknown>[]> {
    try {
      const pipeline: object[] = [
        { $match: { tenantId, deletedAt: { $exists: false } } }
      ];

      // Add filters
      if (searchDto.accountId) {
        pipeline.push({ $match: { accountId: searchDto.accountId } });
      }

      if (searchDto.inboxId !== undefined) {
        pipeline.push({ $match: { inboxId: searchDto.inboxId } });
      }

      if (searchDto.reviewerId) {
        pipeline.push({ $match: { reviewerId: searchDto.reviewerId } });
      }

      // Add sorting
      let sortField = 'reviewedAt';
      let sortOrder = -1;

      if (searchDto.sortBy === 'createdAt') {
        sortField = 'createdAt';
      }

      if (searchDto.sortOrder === 'asc') {
        sortOrder = 1;
      }

      pipeline.push({ $sort: { [sortField]: sortOrder } });

      // Add pagination
      pipeline.push({ $skip: searchDto.skip || 0 });
      pipeline.push({ $limit: searchDto.limit || 100 });

      const results = await this.chatwootStorage.aggregateReviewedConversations(pipeline);

      this.logger.debug(`Found ${results.length} reviewed conversations for tenant ${tenantId}`);
      return results;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to get reviewed conversations for tenant {*}', { tenantId, error: message, stack });
      throw error;
    }
  }

  /**
   * Checks if a conversation is already reviewed
   */
  async isConversationReviewed(accountId: string, inboxId: number, conversationId: number, tenantId: ObjectId): Promise<boolean> {
    try {
      const existingReview = await this.chatwootStorage.findReviewedConversationByUniqueKey(tenantId, accountId, inboxId, conversationId);
      return !!existingReview;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to check if conversation is reviewed {*}', { error: message, stack });
      throw error;
    }
  }
}
