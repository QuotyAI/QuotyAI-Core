import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import crypto from 'crypto';
import { ConversationStorage } from '../../../storage/omnichannel/conversation-storage.js';
import { env } from '../../../config/env.config.js';
import { NativeInboxDoc } from '../../../collections/omnichannel.collections.js';
import {
  TelegramBotInfo,
  TelegramAuthResult,
  TelegramInboxResult,
  TelegramWebhookStatus,
  TelegramInboxHealthStatus,
  DeleteTelegramInboxResult,
  UpdateTelegramWebhookUrlResult,
  TelegramTokenStatusResponse,
  TelegramAuthResultSchema,
  TelegramBotInfoSchema,
  TelegramInboxResultSchema,
  TelegramWebhookStatusSchema,
  TelegramInboxHealthStatusSchema,
  DeleteTelegramInboxResultSchema,
  TelegramTokenStatusResponseSchema,
  UpdateTelegramWebhookUrlResultSchema,
} from '../../../schemas/omnichannel/telegram.schema.js';
import { InboxHealthLevel, MessageDirection, NativeInboxChannelType, NativeInboxStatus, InboxHealthLevelEnum, AssistantRole, SendingMessageMode, TelegramTokenStatus } from '../../../schemas/enums.schema.js';
import type {
  CreateTelegramInbox,
  UpdateTelegramWebhookUrl
} from '../../../schemas/omnichannel/telegram.schema.js';
import { UnifiedNativeInboxConversationService } from '../unified-native-inbox-conversation.service.js';
import { BusinessesService } from '../../businesses/businesses.service.js';
import { BusinessStorage } from '../../../storage/businesses/business-storage.js';

// ============================================================================
// Telegram API Response Types
// ============================================================================

interface TelegramApiResponse {
  ok: boolean;
  description?: string;
}

interface TelegramUserResponse {
  id: number;
  is_bot: boolean;
  first_name: string;
  username: string;
  can_join_groups?: boolean;
  can_read_all_group_messages?: boolean;
  supports_inline_queries?: boolean;
}

interface TelegramGetMeResponse extends TelegramApiResponse {
  result?: TelegramUserResponse;
}

interface TelegramWebhookInfoResponse extends TelegramApiResponse {
  result?: {
    url: string;
    pending_update_count: number;
  };
}

/**
 * Telegram Channel Lifecycle Service
 * 
 * Handles inbox CRUD, token management, webhook subscriptions, and health monitoring.
 * Used by frontend for channel lifecycle management.
 */
@injectable()
export class TelegramChannelLifecycleService {
  private readonly logger = getLogger(TelegramChannelLifecycleService.name);

  constructor(
    private readonly conversationStorage: ConversationStorage,
    private readonly unifiedConversationService: UnifiedNativeInboxConversationService,
    private readonly businessesService: BusinessesService,
    private readonly businessStorage: BusinessStorage,
  ) { }

  // ============================================================================
  // Private Helpers (DRY)
  // ============================================================================

  private getBaseUrl(): string {
    return env('APP_API_URL') || 'https://api.quotyai.com';
  }

  private getWebhookUrl(): string {
    return `${this.getBaseUrl()}/omnichannel/webhooks/telegram`;
  }

  private buildTelegramApiUrl(token: string, method: string): string {
    return `https://api.telegram.org/bot${token}/${method}`;
  }

  private async callTelegramApi<T extends TelegramApiResponse>(
    token: string,
    method: string,
    body?: object,
  ): Promise<T> {
    const url = this.buildTelegramApiUrl(token, method);
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return response.json() as Promise<T>;
  }

  private async findInboxById(inboxId: string, tenantId: ObjectId): Promise<NativeInboxDoc | null> {
    return this.conversationStorage.getInboxByTenantAndId(inboxId, tenantId);
  }

  private async ensureInboxExists(inboxId: string, tenantId: ObjectId): Promise<NativeInboxDoc> {
    const inbox = await this.findInboxById(inboxId, tenantId);
    if (!inbox) throw new Error('Inbox not found');
    return inbox;
  }

  // ============================================================================
  // Token Management
  // ============================================================================

  private generateWebhookSecret(): string {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  async validateBotToken(token: string): Promise<TelegramAuthResult> {
    if (!token || !token.includes(':')) {
      return TelegramAuthResultSchema.parse({
        success: false,
        tokenStatus: TelegramTokenStatus.INVALID,
        error: 'Invalid token format. Expected format: "123456789:ABCdefGHIjklMNOpqrsTUVwxyz"',
      });
    }

    try {
      const data = await this.callTelegramApi<TelegramGetMeResponse>(token, 'getMe');

      if (!data.ok || !data.result) {
        return TelegramAuthResultSchema.parse({
          success: false,
          tokenStatus: TelegramTokenStatus.INVALID,
          error: data.description || 'Invalid bot token',
        });
      }

      const botInfo: TelegramBotInfo = TelegramBotInfoSchema.parse({
        id: data.result.id,
        firstName: data.result.first_name,
        username: data.result.username,
        canJoinGroups: data.result.can_join_groups,
        canReadAllGroupMessages: data.result.can_read_all_group_messages,
        supportsInlineQueries: data.result.supports_inline_queries,
      });

      return TelegramAuthResultSchema.parse({ success: true, botInfo, tokenStatus: TelegramTokenStatus.VALID });
    } catch (error) {
      return TelegramAuthResultSchema.parse({
        success: false,
        tokenStatus: TelegramTokenStatus.INVALID,
        error: error instanceof Error ? error.message : 'Unknown error during token validation',
      });
    }
  }

  // ============================================================================
  // Inbox CRUD
  // ============================================================================

  async createTelegramInbox(
    tenantId: ObjectId,
    body: CreateTelegramInbox,
  ): Promise<TelegramInboxResult> {
    const { telegramApiToken: botToken, name: inboxName, apiKeyId, defaultAiReplyAssistantAssignment, businessEntityId } = body;

    const validationResult = await this.validateBotToken(botToken);
    if (!validationResult.success || !validationResult.botInfo) {
      throw new Error(validationResult.error || 'Invalid bot token');
    }

    const botInfo = validationResult.botInfo;

    const existingInbox = await this.conversationStorage.getInboxByBotToken(botToken);

    if (existingInbox) {
      throw new Error('An inbox already exists for this bot token');
    }

    // Handle business entity
    let businessEntity;
    const finalInboxName = inboxName || `Telegram - ${botInfo.firstName}`;

    if (businessEntityId) {
      // Validate provided business entity exists and belongs to tenant
      businessEntity = await this.businessStorage.getBusinessEntityById(tenantId, businessEntityId);
      if (!businessEntity) {
        throw new Error('Business entity not found or does not belong to this tenant');
      }
    } else {
      // Create new default business entity
      businessEntity = await this.businessesService.createBusinessEntity(tenantId, {
        name: finalInboxName,
      });
    }

    const webhookSecret = this.generateWebhookSecret();
    const webhookUrl = this.getWebhookUrl();

    const webhookConfigured = await this.setWebhook(botToken, webhookUrl, webhookSecret);
    
    if (!webhookConfigured) {
      throw new Error('Failed to configure webhook with Telegram');
    }

    const inbox: Omit<NativeInboxDoc, '_id'> = {
      tenantId: new ObjectId(tenantId),
      businessEntityId: businessEntity._id,
      name: finalInboxName,
      channel: NativeInboxChannelType.TELEGRAM,
      status: NativeInboxStatus.ACTIVE,
      credentials: { botToken, botUsername: botInfo.username },
      webhookUrl,
      webhookSecret,
      defaultAiReplyAssistantAssignment,
      createdAt: new Date(),
    };

    const insertedId = await this.conversationStorage.createInbox(inbox as Omit<NativeInboxDoc, '_id'>);

    this.logger.info(`Created Telegram inbox ${insertedId} for bot @${botInfo.username} with business entity ${businessEntity._id}`);

    return TelegramInboxResultSchema.parse({
      ...inbox,
      _id: insertedId.toString(),      
      channel: NativeInboxChannelType.TELEGRAM,
      status: inbox.status,
      botId: botInfo.id,
      botUsername: botInfo.username,
      botFirstName: botInfo.firstName,
      webhookUrl,
      webhookConfigured: true,
    });
  }

  async setWebhook(botToken: string, webhookUrl: string, secretToken: string): Promise<boolean> {
    try {
      const data = await this.callTelegramApi<{ ok: boolean; description?: string }>(botToken, 'setWebhook', {
        url: `${webhookUrl}/${botToken}`,
        secret_token: secretToken,
        allowed_updates: ['message', 'callback_query', 'edited_message'],
        max_connections: 40,
      });

      if (!data.ok) {
        this.logger.error(`Failed to set webhook: ${data.description || 'Unknown error'}`);
        return false;
      }
      return true;
    } catch (error) {
      this.logger.error(`Error setting webhook: ${error}`);
      return false;
    }
  }

  async deleteWebhook(botToken: string): Promise<boolean> {
    try {
      const data = await this.callTelegramApi<{ ok: boolean; description?: string }>(botToken, 'deleteWebhook', {
        drop_pending_updates: true,
      });

      if (!data.ok) {
        this.logger.error(`Failed to delete webhook: ${data.description || 'Unknown error'}`);
        return false;
      }
      return true;
    } catch (error) {
      this.logger.error(`Error deleting webhook: ${error}`);
      return false;
    }
  }

  async getWebhookInfo(botToken: string): Promise<TelegramWebhookStatus> {
    try {
      const data = await this.callTelegramApi<TelegramWebhookInfoResponse>(botToken, 'getWebhookInfo');

      if (!data.ok) {
        return TelegramWebhookStatusSchema.parse({ isConfigured: false, error: data.description || 'Failed to get webhook info' });
      }

      return TelegramWebhookStatusSchema.parse({
        isConfigured: !!(data.result?.url && data.result.url.length > 0),
        url: data.result?.url,
        pendingUpdateCount: data.result?.pending_update_count,
      });
    } catch (error) {
      return TelegramWebhookStatusSchema.parse({ isConfigured: false, error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Get inbox by bot username
   */
  async getInboxByBotUsername(botUsername: string, tenantId?: string): Promise<NativeInboxDoc | null> {
    const tid = tenantId ? new ObjectId(tenantId) : undefined;
    return this.conversationStorage.getInboxByBotUsername(botUsername, tid);
  }

  /**
   * Get inbox by bot token
   */
  async getInboxByBotToken(botToken: string, tenantId?: string): Promise<NativeInboxDoc | null> {
    this.logger.debug(`getInboxByBotToken called with token: ${!!botToken}`);
    const tid = tenantId ? new ObjectId(tenantId) : undefined;
    const result = await this.conversationStorage.getInboxByBotToken(botToken, tid);
    this.logger.debug(`getInboxByBotToken result: ${result ? result._id : null}`);
    return result;
  }

  /**
   * Get inbox by ID
   */
  async getInboxById(inboxId: string, tenantId?: ObjectId): Promise<NativeInboxDoc | null> {
    if (tenantId) {
      return this.conversationStorage.getInboxByTenantAndId(inboxId, tenantId);
    }
    return this.conversationStorage.getInboxById(new ObjectId(inboxId));
  }

  /**
   * Get inbox by chat ID
   */
  async getInboxByChatId(chatId: string, tenantId?: ObjectId): Promise<NativeInboxDoc | null> {
    if (!tenantId) return null;

    const conversation = await this.conversationStorage.getConversationByExternalId(tenantId, NativeInboxChannelType.TELEGRAM, chatId);

    if (conversation) {
      return this.getInboxById(conversation.inboxId.toString(), tenantId);
    }

    return null;
  }

  /**
   * Get all Telegram inboxes for a tenant
   */
  async getInboxesByTenantId(tenantId: ObjectId, businessEntityId?: ObjectId): Promise<NativeInboxDoc[]> {
    const inboxes = await this.conversationStorage.getInboxesByChannel(tenantId, NativeInboxChannelType.TELEGRAM);
    if (businessEntityId) {
      return inboxes.filter(i => i.businessEntityId?.toString() === businessEntityId.toString());
    }
    return inboxes;
  }

  async deleteInbox(tenantId: ObjectId, inboxId: string): Promise<DeleteTelegramInboxResult> {
    const inbox = await this.ensureInboxExists(inboxId, tenantId);

    try {
      if (inbox.credentials?.botToken) {
        await this.deleteWebhook(inbox.credentials.botToken);
      }

      const archivedConversations = await this.unifiedConversationService.archiveConversations(tenantId, inboxId);

      await this.conversationStorage.softDeleteInbox(inboxId, NativeInboxStatus.DISCONNECTED);

      this.logger.info(`Soft deleted inbox ${inboxId}, archived ${archivedConversations} conversations`);
      return DeleteTelegramInboxResultSchema.parse({ success: true, inboxId, archivedConversations });
    } catch (error) {
      return DeleteTelegramInboxResultSchema.parse({ success: false, inboxId, error: error instanceof Error ? error.message : 'Unknown error during deletion' });
    }
  }

  // ============================================================================
  // Health & Status
  // ============================================================================

  async getTokenStatus(tenantId: ObjectId, inboxId: string): Promise<TelegramTokenStatusResponse> {
    const inbox = await this.findInboxById(inboxId, tenantId);
    if (!inbox) throw new Error('Inbox not found');

    const botToken = inbox.credentials?.botToken;
    if (!botToken) {
      return TelegramTokenStatusResponseSchema.parse({ isValid: false, error: 'No bot token found for this inbox' });
    }

    const validationResult = await this.validateBotToken(botToken);
    return TelegramTokenStatusResponseSchema.parse({ isValid: validationResult.success, botInfo: validationResult.botInfo, error: validationResult.error });
  }

  async getWebhookStatus(inboxId: string, tenantId: ObjectId): Promise<TelegramWebhookStatus> {
    const inbox = await this.findInboxById(inboxId, tenantId);
    if (!inbox) throw new Error('Inbox not found');

    const botToken = inbox.credentials?.botToken;
    if (!botToken) {
      return TelegramWebhookStatusSchema.parse({ isConfigured: false, error: 'No bot token found for this inbox' });
    }

    const webhookInfo = await this.getWebhookInfo(botToken);
    if (inbox.credentials?.lastWebhookReceivedAt) {
      webhookInfo.lastWebhookReceivedAt = inbox.credentials.lastWebhookReceivedAt;
    }
    return TelegramWebhookStatusSchema.parse(webhookInfo);
  }

  async getInboxHealth(tenantId: ObjectId, inboxId: string): Promise<TelegramInboxHealthStatus> {
    const inbox = await this.findInboxById(inboxId, tenantId);
    if (!inbox) throw new Error('Inbox not found');

    const issues: string[] = [];

    const tokenStatus = await this.getTokenStatus(tenantId, inboxId);
    if (!tokenStatus.isValid) {
      issues.push(`Token invalid: ${tokenStatus.error || 'Unknown error'}`);
    }

    const webhookStatus = await this.getWebhookStatus(inboxId, tenantId);
    if (!webhookStatus.isConfigured) {
      issues.push(`Webhook not configured: ${webhookStatus.error || 'Unknown error'}`);
    }

    let apiConnectivity = false;
    try {
      if (inbox.credentials?.botToken) {
        const validationResult = await this.validateBotToken(inbox.credentials.botToken);
        apiConnectivity = validationResult.success;
      }
      if (!apiConnectivity) {
        issues.push('Cannot connect to Telegram API');
      }
    } catch {
      issues.push('Telegram API connectivity check failed');
      apiConnectivity = false;
    }

    if (webhookStatus.pendingUpdateCount && webhookStatus.pendingUpdateCount > 10) {
      issues.push(`High pending update count: ${webhookStatus.pendingUpdateCount}`);
    }

    let status: InboxHealthLevel = InboxHealthLevelEnum.HEALTHY;
    if (issues.length > 0) {
      status = tokenStatus.isValid && apiConnectivity ? InboxHealthLevelEnum.DEGRADED : InboxHealthLevelEnum.ERROR;
    }

    return TelegramInboxHealthStatusSchema.parse({
      status,
      token: tokenStatus,
      webhook: webhookStatus,
      apiConnectivity,
      lastCheckedAt: new Date(),
      issues: issues.length > 0 ? issues : undefined,
    });
  }

  // ============================================================================
  // Statistics & Utility
  // ============================================================================

  /**
   * Get inbox statistics
   */
  async getInboxStats(tenantId: ObjectId, inboxId: string): Promise<{
    totalConversations: number;
    totalMessagesReceived: number;
    totalMessagesSent: number;
    avgResponseTimeMinutes: number;
  }> {
    try {
      const inboxObjId = new ObjectId(inboxId);
      const tenantObjId = new ObjectId(tenantId);

      const totalConversations = await this.conversationStorage.countConversationsByInbox(inboxObjId, tenantObjId);

      const totalMessagesReceived = await this.conversationStorage.countMessagesByChannelInbox(
        inboxObjId, tenantObjId, NativeInboxChannelType.TELEGRAM, MessageDirection.INBOUND,
      );

      const totalMessagesSent = await this.conversationStorage.countMessagesByChannelInbox(
        inboxObjId, tenantObjId, NativeInboxChannelType.TELEGRAM, MessageDirection.OUTBOUND,
      );

      // Calculate avg response time (simplified)
      const avgResponseTimeMinutes = 0;

      return { totalConversations, totalMessagesReceived, totalMessagesSent, avgResponseTimeMinutes };
    } catch (error) {
      this.logger.error(`Error getting inbox stats for ${inboxId}: ${error}`);
      return { totalConversations: 0, totalMessagesReceived: 0, totalMessagesSent: 0, avgResponseTimeMinutes: 0 };
    }
  }

  /**
   * Update the last webhook received timestamp
   */
  async updateLastWebhookReceived(inboxId: string, tenantId: ObjectId): Promise<void> {
    this.logger.debug(`updateLastWebhookReceived called for inbox: ${inboxId}`);
    try {
      await this.conversationStorage.updateInboxById(inboxId, {
        'credentials.lastWebhookReceivedAt': new Date(),
        updatedAt: new Date(),
      } as Partial<NativeInboxDoc>);
      this.logger.debug(`updateLastWebhookReceived completed for inbox: ${inboxId}`);
    } catch (error) {
      this.logger.warn(`updateLastWebhookReceived error: ${error}`);
      this.logger.error(`Error updating last webhook received for inbox ${inboxId}: ${error}`);
    }
  }

  async refreshWebhook(tenantId: ObjectId, inboxId: string): Promise<TelegramWebhookStatus> {
    const inbox = await this.ensureInboxExists(inboxId, tenantId);

    const botToken = inbox.credentials?.botToken;
    if (!botToken) {
      return TelegramWebhookStatusSchema.parse({ isConfigured: false, error: 'No bot token found for this inbox' });
    }

    const webhookUrl = inbox.webhookUrl || `${this.getBaseUrl()}/omnichannel/webhooks/telegram`;
    const webhookSecret = inbox.webhookSecret || this.generateWebhookSecret();

    const success = await this.setWebhook(botToken, webhookUrl, webhookSecret);

    if (success) {
      await this.conversationStorage.updateTelegramInboxWebhookSecret(inboxId, webhookSecret);
    }

    return TelegramWebhookStatusSchema.parse({ isConfigured: success, url: webhookUrl, error: success ? undefined : 'Failed to refresh webhook' });
  }

  async updateWebhookUrl(
    tenantId: ObjectId,
    inboxId: string,
    body: UpdateTelegramWebhookUrl,
  ): Promise<UpdateTelegramWebhookUrlResult> {
    const { webhookUrl: newWebhookUrl, secretToken } = body;
    const inbox = await this.ensureInboxExists(inboxId, tenantId);

    const botToken = inbox.credentials?.botToken;
    if (!botToken) {
      return UpdateTelegramWebhookUrlResultSchema.parse({ success: false, inboxId, error: 'No bot token found for this inbox' });
    }

    try {
      new URL(newWebhookUrl);
      if (!['http:', 'https:'].includes(new URL(newWebhookUrl).protocol)) {
        return UpdateTelegramWebhookUrlResultSchema.parse({ success: false, inboxId, error: 'Invalid webhook URL protocol' });
      }
    } catch {
      return UpdateTelegramWebhookUrlResultSchema.parse({ success: false, inboxId, error: 'Invalid webhook URL format' });
    }

    try {
      await this.deleteWebhook(botToken);

      const webhookSecret = secretToken || inbox.webhookSecret || this.generateWebhookSecret();
      const webhookConfigured = await this.setWebhook(botToken, newWebhookUrl, webhookSecret);

      if (!webhookConfigured) {
        return UpdateTelegramWebhookUrlResultSchema.parse({ success: false, inboxId, error: 'Failed to configure new webhook' });
      }

      await this.conversationStorage.updateInboxById(inboxId, {
        webhookUrl: newWebhookUrl,
        webhookSecret,
        status: NativeInboxStatus.ACTIVE,
        updatedAt: new Date(),
      } as Partial<NativeInboxDoc>);

      this.logger.info(`Successfully updated webhook URL for inbox ${inboxId} to ${newWebhookUrl}`);
      return UpdateTelegramWebhookUrlResultSchema.parse({ success: true, inboxId });
    } catch (error) {
      return UpdateTelegramWebhookUrlResultSchema.parse({ success: false, inboxId, error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }
}
