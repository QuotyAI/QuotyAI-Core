import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import {
  FacebookPage,
  FacebookAuthResult,
  FacebookInboxResult,
  ReconnectFacebookInboxResult,
  FacebookTokenStatusResponse,
  RefreshFacebookTokenResult,
  FacebookInboxHealthStatus,
  FacebookWebhookStatus,
  FacebookPageAccessToken,
  ExchangeFacebookAuthCode,
  CreateFacebookInbox,
  ReconnectFacebookInbox,
  UpdateFacebookWebhookUrl,
  UpdateFacebookWebhookUrlResult,
  FacebookAuthResultSchema,
  FacebookTokenStatusResponseSchema,
  RefreshFacebookTokenResultSchema,
  FacebookWebhookStatusSchema,
  FacebookInboxResultSchema,
  ReconnectFacebookInboxResultSchema,
  FacebookInboxHealthStatusSchema,
  DeleteFacebookInboxResultSchema,
  UpdateFacebookWebhookUrlResultSchema,
} from '../../../schemas/omnichannel/facebook.schema.js';
import { NativeInboxDoc, NativeInboxFacebookMessageDoc } from '../../../collections/omnichannel.collections.js';
import { ConversationStorage } from '../../../storage/omnichannel/conversation-storage.js';
import { env } from '../../../config/env.config.js';
import { InboxHealthLevel, MessageDirection, NativeInboxChannelType, NativeInboxStatus, InboxHealthLevelEnum, AssistantRole, SendingMessageMode, FacebookTokenStatus } from '../../../schemas/enums.schema.js';
import { ConversationAiAssignment } from '../../../schemas/omnichannel/native-inbox-common.schema.js';
import { FacebookSdkService } from './facebook-sdk.service.js';
import { UnifiedNativeInboxConversationService } from '../unified-native-inbox-conversation.service.js';
import { BusinessesService } from '../../businesses/businesses.service.js';
import { BusinessStorage } from '../../../storage/businesses/business-storage.js';

// ============================================================================
// Facebook API Response Types
// ============================================================================

interface FacebookPagesResponse {
  data: Array<{
    id: string;
    name: string;
    access_token: string;
    picture?: { data: { url: string } };
    category: string;
  }>;
}

interface FacebookErrorResponse {
  error: { message: string };
}

interface FacebookSubscribedAppsResponse {
  data: Array<{ subscribed_fields: string[] }>;
}

interface FacebookSuccessResponse {
  success: boolean;
}

/**
 * Facebook Channel Lifecycle Service
 * 
 * Handles inbox CRUD, token management, webhook subscriptions, and health monitoring.
 * Uses FacebookSdkService for all Graph API calls (DRY principle).
 */
@injectable()
export class FacebookChannelLifecycleService {
  private readonly logger = getLogger(FacebookChannelLifecycleService.name);
  private readonly graphApiVersion: string;
  private readonly graphApiBaseUrl: string;
  private readonly appId: string;
  private readonly appSecret: string;
  private readonly webhookVerifyToken: string;

  constructor(
    private readonly conversationStorage: ConversationStorage,
    private readonly facebookSdkService: FacebookSdkService,
    private readonly unifiedNativeInboxConversationService: UnifiedNativeInboxConversationService,
    private readonly businessesService: BusinessesService,
    private readonly businessStorage: BusinessStorage,
  ) {
    this.graphApiVersion = env('FB_GRAPH_API_VERSION', 'v25.0');
    this.graphApiBaseUrl = `https://graph.facebook.com/${this.graphApiVersion}`;
    this.appId = env('FB_APP_ID');
    this.appSecret = env('FB_APP_SECRET');
    this.webhookVerifyToken = env('FB_WEBHOOK_VERIFY_TOKEN');
  }

  // ============================================================================
  // Private Helpers (DRY)
  // ============================================================================

  private getBaseUrl(): string {
    return env('APP_API_URL') || 'https://api.quotyai.com';
  }

  private getWebhookUrl(): string {
    return `${this.getBaseUrl()}/omnichannel/webhooks/facebook`;
  }

  private buildFacebookApiUrl(path: string): string {
    return `${this.graphApiBaseUrl}/${path}`;
  }

  private async callFacebookApi<T>(
    path: string,
    accessToken: string,
    method: 'GET' | 'POST' | 'DELETE' = 'GET',
    body?: object,
  ): Promise<T | FacebookErrorResponse> {
    const url = new URL(this.buildFacebookApiUrl(path));
    url.searchParams.set('access_token', accessToken);

    const response = await fetch(url.toString(), {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });

    return response.json() as Promise<T | FacebookErrorResponse>;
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
  // OAuth & Token Management
  // ============================================================================

  /**
   * Exchange OAuth authorization code for user access token, then get page access tokens
   */
  async exchangeAuthCodeForToken(body: ExchangeFacebookAuthCode): Promise<FacebookAuthResult> {
    const { code, redirectUri } = body;
    try {
      // Step 1: Exchange code for user access token using SDK
      const userTokenResult = await this.facebookSdkService.exchangeCodeForLongLivedToken(
        code,
        redirectUri,
        this.appId,
        this.appSecret
      );

      if (userTokenResult.error || !userTokenResult.accessToken) {
        return FacebookAuthResultSchema.parse({
          success: false,
          tokenStatus: FacebookTokenStatus.INVALID,
          error: userTokenResult.error,
        });
      }

      const userAccessToken = userTokenResult.accessToken;

      // Step 2: Get pages the user manages with their page access tokens
      const pagesData = await this.callFacebookApi<FacebookPagesResponse>(
        'me/accounts',
        userAccessToken,
      );

      if ('error' in pagesData) {
        return FacebookAuthResultSchema.parse({
          success: false,
          tokenStatus: FacebookTokenStatus.INVALID,
          error: pagesData.error.message,
        });
      }

      if (!pagesData.data || pagesData.data.length === 0) {
        return FacebookAuthResultSchema.parse({
          success: false,
          tokenStatus: FacebookTokenStatus.VALID,
          error: 'No pages found. User must be an admin of at least one Facebook Page.',
        });
      }

      // Map all pages and their access tokens
      const pages: FacebookPage[] = pagesData.data.map(page => ({
        pageId: page.id,
        pageName: page.name,
        pictureUrl: page.picture?.data?.url,
        category: page.category,
      }));

      // Create an array of page access tokens for OpenAPI
      const pageAccessTokens: FacebookPageAccessToken[] = pagesData.data.map(page => ({
        pageId: page.id,
        accessToken: page.access_token,
      }));

      return FacebookAuthResultSchema.parse({
        success: true,
        pages,
        pageAccessTokens,
        tokenStatus: FacebookTokenStatus.VALID,
      });
    } catch (error) {
      this.logger.error('Error exchanging auth code {*}', { error });
      return FacebookAuthResultSchema.parse({
        success: false,
        tokenStatus: 'invalid' as const,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get token status by validating with Facebook Graph API
   */
  async getTokenStatus(
    tenantId: ObjectId,
    inboxId: string,
  ): Promise<FacebookTokenStatusResponse> {
    const inbox = await this.ensureInboxExists(inboxId, tenantId);

    const accessToken = inbox.credentials?.accessToken;
    if (!accessToken) {
      return FacebookTokenStatusResponseSchema.parse({
        isValid: false,
        error: 'No access token found for this inbox',
      });
    }

    try {
      // Use SDK for token validation
      const tokenDebug = await this.facebookSdkService.debugToken(accessToken, this.appId, this.appSecret);

      if (tokenDebug.error || !tokenDebug.isValid) {
        return FacebookTokenStatusResponseSchema.parse({
          isValid: false,
          error: tokenDebug.error || 'Token invalid',
        });
      }

      const expiresAt = tokenDebug.expiresAt 
        ? new Date(tokenDebug.expiresAt * 1000)
        : undefined;
      const daysUntilExpiration = expiresAt
        ? Math.ceil((expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        : undefined;

      if (expiresAt) {
        await this.conversationStorage.updateInboxById(inboxId, {
          'credentials.tokenExpiresAt': expiresAt,
          updatedAt: new Date(),
        } as Partial<NativeInboxDoc>);
      }

      return FacebookTokenStatusResponseSchema.parse({
        isValid: true,
        expiresAt: expiresAt?.toISOString(),
        daysUntilExpiration,
        scopes: tokenDebug.scopes,
        permissions: tokenDebug.scopes,
      });
    } catch (error) {
      this.logger.error('Error checking token status {*}', { error });
      return FacebookTokenStatusResponseSchema.parse({
        isValid: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Refresh the page access token by exchanging for a long-lived token
   */
  async refreshToken(
    tenantId: ObjectId,
    inboxId: string,
  ): Promise<RefreshFacebookTokenResult> {
    const inbox = await this.ensureInboxExists(inboxId, tenantId);

    const currentToken = inbox.credentials?.accessToken;
    if (!currentToken) {
      return RefreshFacebookTokenResultSchema.parse({
        success: false,
        error: 'No access token found for this inbox',
      });
    }

    try {
      // Use SDK to exchange for long-lived token
      const result = await this.facebookSdkService.exchangeCodeForLongLivedToken(
        currentToken, // Use current token as the code
        '', // Redirect URI not needed for token exchange
        this.appId,
        this.appSecret
      );

      if (!result.accessToken) {
        return RefreshFacebookTokenResultSchema.parse({
          success: false,
          error: result.error || 'Failed to refresh token',
        });
      }

      // Calculate expiration date (long-lived tokens typically last 60 days)
      const expiresAt = result.expiresIn 
        ? new Date(Date.now() + result.expiresIn * 1000)
        : new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);

      await this.conversationStorage.updateInboxById(inboxId, {
        'credentials.accessToken': result.accessToken,
        'credentials.tokenExpiresAt': expiresAt,
        'credentials.lastTokenRefreshAt': new Date(),
        updatedAt: new Date(),
      } as Partial<NativeInboxDoc>);

      this.logger.info(`Successfully refreshed token for inbox ${inboxId}, expires at ${expiresAt}`);

      return RefreshFacebookTokenResultSchema.parse({
        success: true,
        expiresAt: expiresAt.toISOString(),
      });
    } catch (error) {
      this.logger.error('Error refreshing token {*}', { error });
      return RefreshFacebookTokenResultSchema.parse({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  // ============================================================================
  // Webhook Subscription Management
  // ============================================================================

  /**
   * Subscribe app to page webhooks for messaging events
   */
  async subscribeAppToPageWebhooks(pageId: string, accessToken: string): Promise<boolean> {
    try {
      const data = await this.callFacebookApi<FacebookSuccessResponse>(
        `${pageId}/subscribed_apps`,
        accessToken,
        'POST',
        {
          subscribed_fields: ['messages', 'messaging_postbacks', 'message_deliveries', 'message_reads'],
        },
      );

      if ('error' in data) {
        this.logger.error(`FB webhook subscription error: ${data.error.message}`);
        return false;
      }

      return data.success === true;
    } catch (error) {
      this.logger.error(`Error subscribing to webhooks: ${error}`);
      return false;
    }
  }

  /**
   * Unsubscribe app from page webhooks
   */
  async unsubscribeAppFromPageWebhooks(pageId: string, accessToken: string): Promise<boolean> {
    try {
      const data = await this.callFacebookApi<FacebookSuccessResponse>(
        `${pageId}/subscribed_apps`,
        accessToken,
        'DELETE',
      );

      if ('error' in data) {
        this.logger.error(`FB webhook unsubscribe error: ${data.error.message}`);
        return false;
      }

      return data.success === true;
    } catch (error) {
      this.logger.error(`Error unsubscribing from webhooks: ${error}`);
      return false;
    }
  }

  /**
   * Get webhook subscription status from Facebook
   */
  async getWebhookStatus(
    inboxId: string,
    tenantId: ObjectId,
  ): Promise<FacebookWebhookStatus> {
    const inbox = await this.ensureInboxExists(inboxId, tenantId);

    const pageId = inbox.credentials?.pageId;
    const accessToken = inbox.credentials?.accessToken;

    if (!pageId || !accessToken) {
      return FacebookWebhookStatusSchema.parse({
        isConfigured: false,
        error: 'Inbox credentials not configured',
      });
    }

    try {
      // Query Facebook API for subscribed apps
      const data = await this.callFacebookApi<FacebookSubscribedAppsResponse>(
        `${pageId}/subscribed_apps`,
        accessToken,
      );

      if ('error' in data) {
        this.logger.error(`FB webhook status error: ${data.error.message}`);
        return FacebookWebhookStatusSchema.parse({
          isConfigured: false,
          error: data.error.message,
        });
      }

      const subscribedApps = data.data || [];
      const isConfigured = subscribedApps.length > 0;
      const subscribedFields = isConfigured
        ? subscribedApps[0].subscribed_fields
        : [];

      return FacebookWebhookStatusSchema.parse({
        isConfigured,
        subscribedFields,
        subscribedApps,
        rawResponse: data,
        lastWebhookReceivedAt: inbox.credentials?.lastWebhookReceivedAt?.toISOString() || undefined,
      });
    } catch (error) {
      this.logger.error('Error getting webhook status {*}', { error });
      return FacebookWebhookStatusSchema.parse({
        isConfigured: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  // ============================================================================
  // Inbox CRUD Operations
  // ============================================================================

  /**
   * Create a Facebook Messenger inbox in MongoDB
   */
  async createFacebookInbox(
    tenantId: ObjectId,
    body: CreateFacebookInbox,
  ): Promise<FacebookInboxResult> {
    const { pageId, pageAccessToken, name, defaultAiReplyAssistantAssignment, businessEntityId } = body;
    const inboxName = name || '';

    // Get page info first using SDK
    const pageInfo = await this.facebookSdkService.getPageInfo(pageId, pageAccessToken);
    if (!pageInfo) {
      throw new Error('Failed to verify page access');
    }

    // Subscribe to webhooks
    const subscribed = await this.subscribeAppToPageWebhooks(pageId, pageAccessToken);

    // Handle business entity
    let businessEntity;
    const finalInboxName = inboxName || `Facebook - ${pageInfo.pageName}`;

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

    // Generate webhook URL
    const webhookUrl = this.getWebhookUrl();
    
    // Create inbox document
    const inbox: Omit<NativeInboxDoc, '_id'> = {
      tenantId: new ObjectId(tenantId),
      businessEntityId: businessEntity._id,
      name: finalInboxName,
      channel: NativeInboxChannelType.FACEBOOK,
      status: subscribed ? NativeInboxStatus.ACTIVE : NativeInboxStatus.DISCONNECTED,
      credentials: {
        pageId: pageId,
        accessToken: pageAccessToken,
        appSecret: this.appSecret,
      },
      webhookUrl: webhookUrl,
      webhookSecret: this.webhookVerifyToken,
      defaultAiReplyAssistantAssignment: defaultAiReplyAssistantAssignment,
      createdAt: new Date(),
    };

    const insertedId = await this.conversationStorage.createInbox(inbox as Omit<NativeInboxDoc, '_id'>);

    this.logger.info(`Created Facebook inbox ${insertedId} for page ${pageId} with business entity ${businessEntity._id}`);

    return FacebookInboxResultSchema.parse({
      ...inbox,
      _id: insertedId.toString(),      
      channel: NativeInboxChannelType.FACEBOOK,
      status: subscribed ? NativeInboxStatus.ACTIVE : NativeInboxStatus.DISCONNECTED,
      pageId: pageId,
      pageName: pageInfo.pageName,
      webhookUrl: webhookUrl,
      webhooksSubscribed: subscribed,
    });
  }

  /**
   * Get inbox by page ID
   */
  async getInboxByPageId(pageId: string, tenantId?: ObjectId): Promise<NativeInboxDoc | null> {
    return this.conversationStorage.getInboxByPageId(pageId, tenantId);
  }

  /**
   * Get all Facebook inboxes for a tenant
   */
  async getInboxesByTenantId(tenantId: ObjectId, businessEntityId?: ObjectId): Promise<NativeInboxDoc[]> {
    const inboxes = await this.conversationStorage.getInboxesByChannel(tenantId, NativeInboxChannelType.FACEBOOK);
    if (businessEntityId) {
      return inboxes.filter(i => i.businessEntityId?.toString() === businessEntityId.toString());
    }
    return inboxes;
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
   * Update an existing Facebook Messenger inbox
   */
  async updateInbox(
    inboxId: string,
    tenantId: ObjectId,
    updates: {
      inboxName?: string;
      defaultAiReplyAssistantAssignment?: ConversationAiAssignment;
    },
  ): Promise<FacebookInboxResult> {
    const inbox = await this.ensureInboxExists(inboxId, tenantId);

    const updateData: Partial<NativeInboxDoc> = {
      updatedAt: new Date(),
    };

    if (updates.inboxName !== undefined) {
      updateData.name = updates.inboxName;
    }

    // Update AI config if provided
    if (updates.defaultAiReplyAssistantAssignment !== undefined) {
      updateData.defaultAiReplyAssistantAssignment = updates.defaultAiReplyAssistantAssignment;
    }

    await this.conversationStorage.updateInboxById(inboxId, updateData);

    const updatedInbox = await this.conversationStorage.getInboxById(new ObjectId(inboxId));

    if (!updatedInbox) {
      throw new Error('Failed to retrieve updated inbox');
    }

    return FacebookInboxResultSchema.parse({
      ...updatedInbox,
      pageId: updatedInbox.credentials?.pageId || '',
      pageName: updatedInbox.name.replace('Facebook - ', ''),
      webhookUrl: updatedInbox.webhookUrl || '',
      webhooksSubscribed: updatedInbox.status === NativeInboxStatus.ACTIVE,
      createdAt: updatedInbox.createdAt,
    });
  }

  /**
   * Delete/Disconnect a Facebook Messenger inbox (soft delete)
   */
  async deleteInbox(
    inboxId: string,
    tenantId: ObjectId,
  ): Promise<{ success: boolean; inboxId: string; archivedConversations?: number; error?: string }> {
    const inbox = await this.ensureInboxExists(inboxId, tenantId);

    try {
      // Step 1: Unsubscribe from webhooks if we have credentials
      if (inbox.credentials?.pageId && inbox.credentials?.accessToken) {
        await this.unsubscribeAppFromPageWebhooks(
          inbox.credentials.pageId,
          inbox.credentials.accessToken,
        );
      }

      // Step 2: Archive conversations (mark them as archived)
      const archivedConversations = await this.unifiedNativeInboxConversationService.archiveConversations(tenantId, inboxId);

      await this.conversationStorage.softDeleteInbox(inboxId, NativeInboxStatus.DISCONNECTED);

      this.logger.info(`Soft deleted inbox ${inboxId}, archived ${archivedConversations} conversations`);

      return DeleteFacebookInboxResultSchema.parse({
        success: true,
        inboxId,
        archivedConversations,
      });
    } catch (error) {
      this.logger.error('Error deleting inbox {*}', { error });
      return DeleteFacebookInboxResultSchema.parse({
        success: false,
        inboxId,
        error: error instanceof Error ? error.message : 'Unknown error during deletion',
      });
    }
  }

  /**
   * Reconnect an inbox with new authorization
   */
  async reconnectInbox(
    inboxId: string,
    tenantId: ObjectId,
    body: ReconnectFacebookInbox,
  ): Promise<ReconnectFacebookInboxResult> {
    const { pageAccessToken } = body;
    const inbox = await this.ensureInboxExists(inboxId, tenantId);

    try {
      // Step 1: Validate new token by getting page info
      const pageInfo = await this.facebookSdkService.getPageInfo(inbox.credentials.pageId || '', pageAccessToken);
      if (!pageInfo) {
        return ReconnectFacebookInboxResultSchema.parse({
          success: false,
          inboxId,
          error: 'Invalid page access token',
        });
      }

      await this.conversationStorage.updateInboxById(inboxId, {
        'credentials.accessToken': pageAccessToken,
        status: NativeInboxStatus.ACTIVE,
        updatedAt: new Date(),
      } as Partial<NativeInboxDoc>);

      const subscribed = await this.subscribeAppToPageWebhooks(
        inbox.credentials.pageId || '',
        pageAccessToken,
      );

      if (!subscribed) {
        await this.conversationStorage.updateInboxById(inboxId, {
          status: NativeInboxStatus.DISCONNECTED,
        } as Partial<NativeInboxDoc>);

        return ReconnectFacebookInboxResultSchema.parse({
          success: false,
          inboxId,
          error: 'Failed to subscribe to webhooks',
        });
      }

      return ReconnectFacebookInboxResultSchema.parse({
        success: true,
        inboxId,
        platformIdentifier: pageInfo.pageName,
      });
    } catch (error) {
      this.logger.error('Error reconnecting inbox {*}', { error });
      return ReconnectFacebookInboxResultSchema.parse({
        success: false,
        inboxId,
        error: error instanceof Error ? error.message : 'Unknown error during reconnection',
      });
    }
  }

  /**
   * Update webhook URL and resubscribe
   */
  async updateWebhookUrl(
    tenantId: ObjectId,
    inboxId: string,
    body: UpdateFacebookWebhookUrl,
  ): Promise<UpdateFacebookWebhookUrlResult> {
    const { webhookUrl: newWebhookUrl, secretToken } = body;
    const inbox = await this.ensureInboxExists(inboxId, tenantId);

    const pageId = inbox.credentials?.pageId;
    const accessToken = inbox.credentials?.accessToken;

    if (!pageId || !accessToken) {
      return UpdateFacebookWebhookUrlResultSchema.parse({
        success: false,
        inboxId,
        error: 'Inbox credentials not configured',
      });
    }

    // Validate webhook URL format
    try {
      new URL(newWebhookUrl);
      if (!['http:', 'https:'].includes(new URL(newWebhookUrl).protocol)) {
        return UpdateFacebookWebhookUrlResultSchema.parse({
          success: false,
          inboxId,
          error: 'Invalid webhook URL protocol',
        });
      }
    } catch {
      return UpdateFacebookWebhookUrlResultSchema.parse({
        success: false,
        inboxId,
        error: 'Invalid webhook URL format',
      });
    }

    try {
      // Step 1: Unsubscribe from current webhooks
      await this.unsubscribeAppFromPageWebhooks(pageId, accessToken);

      // Step 2: Re-subscribe to webhooks with new URL
      const subscribed = await this.subscribeAppToPageWebhooks(pageId, accessToken);

      if (!subscribed) {
        return UpdateFacebookWebhookUrlResultSchema.parse({
          success: false,
          inboxId,
          error: 'Failed to resubscribe to webhooks',
        });
      }

      const webhookSecret = secretToken || inbox.webhookSecret || this.webhookVerifyToken;
      await this.conversationStorage.updateInboxById(inboxId, {
        webhookUrl: newWebhookUrl,
        webhookSecret,
        status: NativeInboxStatus.ACTIVE,
        updatedAt: new Date(),
      } as Partial<NativeInboxDoc>);

      this.logger.info(`Successfully updated webhook URL for inbox ${inboxId} to ${newWebhookUrl}`);

      return UpdateFacebookWebhookUrlResultSchema.parse({
        success: true,
        inboxId,
        previousWebhookUrl: inbox.webhookUrl || '',
        newWebhookUrl,
        webhooksSubscribed: true,
      });
    } catch (error) {
      this.logger.error('Error updating webhook URL {*}', { error });
      return UpdateFacebookWebhookUrlResultSchema.parse({
        success: false,
        inboxId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  // ============================================================================
  // Health & Monitoring
  // ============================================================================

  /**
   * Get comprehensive health status for an inbox
   */
  async getInboxHealth(
    tenantId: ObjectId,
    inboxId: string,
  ): Promise<FacebookInboxHealthStatus> {
    const inbox = await this.ensureInboxExists(inboxId, tenantId);

    const issues: string[] = [];

    // Check token status
    const tokenStatus = await this.getTokenStatus(tenantId, inboxId);
    if (!tokenStatus.isValid) {
      issues.push(`Token invalid: ${tokenStatus.error || 'Unknown error'}`);
    } else if (tokenStatus.daysUntilExpiration !== undefined && tokenStatus.daysUntilExpiration < 7) {
      issues.push(`Token expires in ${tokenStatus.daysUntilExpiration} days`);
    }

    // Check webhook status
    const webhookStatus = await this.getWebhookStatus(inboxId, tenantId);
    if (!webhookStatus.isConfigured) {
      issues.push(`Webhook not subscribed`);
    }

    // Check API connectivity (simple page info check)
    let apiConnectivity = false;
    try {
      const pageInfo = await this.facebookSdkService.getPageInfo(
        inbox.credentials?.pageId || '',
        inbox.credentials?.accessToken || '',
      );
      apiConnectivity = pageInfo !== null;
      if (!apiConnectivity) {
        issues.push('Cannot connect to Facebook API');
      }
    } catch {
      issues.push('Facebook API connectivity check failed');
    }

    // Determine overall health status
    let status: InboxHealthLevel = InboxHealthLevelEnum.HEALTHY;
    if (issues.length > 0) {
      status = tokenStatus.isValid && apiConnectivity ? InboxHealthLevelEnum.DEGRADED : InboxHealthLevelEnum.ERROR;
    }

    return FacebookInboxHealthStatusSchema.parse({
      status,
      token: tokenStatus,
      webhook: webhookStatus,
      apiConnectivity,
      lastCheckedAt: new Date().toISOString(),
      issues: issues.length > 0 ? issues : undefined,
    });
  }

  // ============================================================================
  // Statistics & Utility
  // ============================================================================

  /**
   * Get inbox statistics for a specific inbox
   */
  async getInboxStats(
    tenantId: ObjectId,
    inboxId: string,
  ): Promise<{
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
        inboxObjId, tenantObjId, NativeInboxChannelType.FACEBOOK, MessageDirection.INBOUND,
      );

      const totalMessagesSent = await this.conversationStorage.countMessagesByChannelInbox(
        inboxObjId, tenantObjId, NativeInboxChannelType.FACEBOOK, MessageDirection.OUTBOUND,
      );

      const conversations = await this.conversationStorage.findConversationsByInbox(inboxObjId, tenantObjId);

      let totalResponseTimeMinutes = 0;
      let responseCount = 0;

      for (const conv of conversations) {
        const messages = await this.conversationStorage.findMessagesByConversationSorted(
          conv._id, tenantObjId, NativeInboxChannelType.FACEBOOK,
        ) as NativeInboxFacebookMessageDoc[];

        let lastInboundTime: Date | null = null;
        for (const msg of messages) {
          if (msg.direction === MessageDirection.INBOUND) {
            lastInboundTime = msg.createdAt;
          } else if (msg.direction === MessageDirection.OUTBOUND && lastInboundTime) {
            const responseTime = (msg.createdAt.getTime() - lastInboundTime.getTime()) / (1000 * 60);
            if (responseTime > 0 && responseTime < 1440) {
              totalResponseTimeMinutes += responseTime;
              responseCount++;
            }
            lastInboundTime = null;
          }
        }
      }

      const avgResponseTimeMinutes = responseCount > 0
        ? Math.round(totalResponseTimeMinutes / responseCount)
        : 0;

      return {
        totalConversations,
        totalMessagesReceived,
        totalMessagesSent,
        avgResponseTimeMinutes,
      };
    } catch (error) {
      this.logger.error('Error getting inbox stats {*}', { error });
      return {
        totalConversations: 0,
        totalMessagesReceived: 0,
        totalMessagesSent: 0,
        avgResponseTimeMinutes: 0,
      };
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
}
