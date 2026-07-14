import { getLogger } from '@logtape/logtape';
import { env } from '../../../config/env.config.js';

/**
 * Facebook SDK Response Types
 * These are internal SDK types that map directly to Facebook Graph API responses
 */

/**
 * SDK Result for send message operations
 */
export interface FbSendMessageResult {
    success: boolean;
    messageId?: string;
    recipientId?: string;
    error?: string;
}

/**
 * SDK Page info - raw data from Facebook API
 */
export interface FbPageInfo {
    pageId: string;
    pageName: string;
    pictureUrl?: string;
    category?: string;
}

/**
 * SDK Page info with insights
 */
export interface FbPageInfoWithInsights {
    pageId: string;
    pageName: string;
    category?: string;
    pictureUrl?: string;
    followersCount?: number;
    likesCount?: number;
    engagement?: {
        week: number;
        month: number;
    };
}

/**
 * SDK User profile
 */
export interface FbUserProfile {
    id: string;
    name: string;
    firstName?: string;
    lastName?: string;
    profilePic?: string;
    locale?: string;
    timezone?: number;
    gender?: string;
}

/**
 * SDK Token debug result
 */
export interface FbTokenDebugResult {
    isValid: boolean;
    expiresAt?: number;
    scopes?: string[];
    error?: string;
}

/**
 * SDK Token exchange result
 */
export interface FbTokenExchangeResult {
    accessToken?: string;
    expiresIn?: number;
    error?: string;
}

/**
 * Facebook Graph API response types
 */
interface FBPageResponse {
    id: string;
    name: string;
    picture?: { data: { url: string } };
    category?: string;
    followers_count?: number;
    fan_count?: number;
}

interface FBPageInsightsResponse {
    data: Array<{
        name: string;
        period: string;
        values: Array<{
            value: number;
            end_time: string;
        }>;
    }>;
}

interface FBSendMessageResponse {
    recipient_id: string;
    message_id: string;
}

interface FBErrorResponse {
    error: {
        message: string;
        type: string;
        code: number;
        error_subcode?: number;
        fbtrace_id?: string;
    };
}

interface FBUserProfileResponse {
    id: string;
    name: string;
    first_name?: string;
    last_name?: string;
    profile_pic?: string;
    locale?: string;
    timezone?: number;
    gender?: string;
}

interface FBLongLivedTokenResponse {
    access_token: string;
    token_type: string;
    expires_in: number;
}

export interface UrlButton {
    type: 'web_url';
    title: string;
    url: string;
    webview_height_ratio?: 'compact' | 'tall' | 'full';
    messenger_extensions?: boolean;
}

export interface CallButton {
    type: 'phone_number';
    title: string;
    payload: string;
}

/**
 * Receipt template for order confirmations
 */
export interface ReceiptTemplateElement {
    title: string;
    subtitle?: string;
    quantity?: number;
    price: number;
    currency: string;
    image_url?: string;
}

export interface ReceiptTemplateAddress {
    street_1: string;
    street_2?: string;
    city: string;
    postal_code: string;
    state: string;
    country: string;
}

export interface ReceiptTemplateSummary {
    subtotal?: number;
    shipping_cost?: number;
    total_tax?: number;
    total_cost: number;
}

export interface ReceiptTemplateAdjustment {
    name: string;
    amount: number;
}

export interface ReceiptTemplate {
    recipient_name: string;
    order_number: string;
    currency: string;
    payment_method: string;
    timestamp?: string;
    elements: ReceiptTemplateElement[];
    address?: ReceiptTemplateAddress;
    summary: ReceiptTemplateSummary;
    adjustments?: ReceiptTemplateAdjustment[];
}

/**
 * Facebook SDK - Low-Level API Client
 * 
 * Consolidates all Facebook Graph API calls:
 * - Messaging (sendMessage, sendTypingIndicator)
 * - Templates (quick replies, generic, button, media, receipt templates)
 * - Page Info (getPageInfo, getPageInfoWithInsights)
 * - User Profile (getUserProfile)
 * - Attachments (sendImage, sendVideo, sendFile, uploadAttachment)
 * 
 * DRY: This replaces duplicate getPageInfo() code that existed in both
 * facebook-inbox.service.ts and facebook-messaging.service.ts
 */
export class FacebookSdkService {
    private readonly logger = getLogger(FacebookSdkService.name);
    private readonly graphApiVersion: string;
    private readonly graphApiBaseUrl: string;

    // Simple in-memory cache for page info with insights
    private pageInfoCache: Map<
        string,
        {
            data: FbPageInfoWithInsights;
            expiresAt: number;
        }
    > = new Map();
    private readonly PAGE_INFO_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

    constructor() {
        this.graphApiVersion = env('FB_GRAPH_API_VERSION', 'v25.0');
        this.graphApiBaseUrl = `https://graph.facebook.com/${this.graphApiVersion}`;
    }

    // =========================================================================
    // Page Info Methods
    // =========================================================================

    /**
     * Get page information using access token
     */
    async getPageInfo(pageId: string, accessToken: string): Promise<FbPageInfo | null> {
        try {
            const url = new URL(`${this.graphApiBaseUrl}/${pageId}`);
            url.searchParams.set('access_token', accessToken);
            url.searchParams.set('fields', 'id,name,picture,category');

            const response = await fetch(url.toString());
            const data = (await response.json()) as FBPageResponse | FBErrorResponse;

            if ('error' in data) {
                this.logger.error('FB page info error {*}', { error: data.error.message });
                return null;
            }

            return {
                pageId: data.id,
                pageName: data.name,
                pictureUrl: data.picture?.data?.url,
                category: data.category,
            };
        } catch (error) {
            this.logger.error('FB page info error {*}', { error });
            return null;
        }
    }

    /**
     * Get page information with insights (followers, likes, engagement)
     * Uses caching to reduce API calls (5 minute TTL)
     */
    async getPageInfoWithInsights(
        pageId: string,
        accessToken: string,
    ): Promise<FbPageInfoWithInsights | null> {
        try {
            // Check cache first
            const cacheKey = `${pageId}`;
            const cached = this.pageInfoCache.get(cacheKey);
            if (cached && cached.expiresAt > Date.now()) {
                this.logger.debug(`Returning cached page info for ${pageId}`);
                return cached.data;
            }

            // Fetch basic page info with followers and likes count
            const pageUrl = new URL(`${this.graphApiBaseUrl}/${pageId}`);
            pageUrl.searchParams.set('access_token', accessToken);
            pageUrl.searchParams.set('fields', 'id,name,picture,category,followers_count,fan_count');

            const pageResponse = await fetch(pageUrl.toString());
            const pageData = (await pageResponse.json()) as FBPageResponse | FBErrorResponse;

            if ('error' in pageData) {
                this.logger.error('FB page info error {*}', { error: pageData.error.message });
                return null;
            }

            // Fetch page insights for engagement metrics
            const insightsUrl = new URL(`${this.graphApiBaseUrl}/${pageId}/insights`);
            insightsUrl.searchParams.set('access_token', accessToken);
            insightsUrl.searchParams.set('metric', 'page_engaged_users');
            insightsUrl.searchParams.set('period', 'week,month');

            const insightsResponse = await fetch(insightsUrl.toString());
            const insightsData = (await insightsResponse.json()) as FBPageInsightsResponse | FBErrorResponse;

            let engagement: { week: number; month: number } | undefined;

            if (!('error' in insightsData) && insightsData.data) {
                const weekData = insightsData.data.find(
                    (item) => item.period === 'week' && item.values.length > 0,
                );
                const monthData = insightsData.data.find(
                    (item) => item.period === 'month' && item.values.length > 0,
                );

                engagement = {
                    week: weekData?.values[weekData.values.length - 1]?.value || 0,
                    month: monthData?.values[monthData.values.length - 1]?.value || 0,
                };
            }

            const result: FbPageInfoWithInsights = {
                pageId: pageData.id,
                pageName: pageData.name,
                category: pageData.category,
                pictureUrl: pageData.picture?.data?.url,
                followersCount: pageData.followers_count,
                likesCount: pageData.fan_count,
                engagement,
            };

            // Store in cache
            this.pageInfoCache.set(cacheKey, {
                data: result,
                expiresAt: Date.now() + this.PAGE_INFO_CACHE_TTL_MS,
            });

            return result;
        } catch (error) {
            this.logger.error('Error getting page info {*}', { error });
            return null;
        }
    }

    /**
     * Clear the page info cache for a specific page or all pages
     */
    clearPageInfoCache(pageId?: string): void {
        if (pageId) {
            this.pageInfoCache.delete(pageId);
            this.logger.debug(`Cleared page info cache for ${pageId}`);
        } else {
            this.pageInfoCache.clear();
            this.logger.debug('Cleared all page info cache');
        }
    }

    // =========================================================================
    // User Profile Methods
    // =========================================================================

    /**
     * Get user profile from Facebook API
     */
    async getUserProfile(
        pageId: string,
        accessToken: string,
        psid: string,
    ): Promise<FbUserProfile | null> {
        try {
            const url = new URL(`${this.graphApiBaseUrl}/${psid}`);
            url.searchParams.set('access_token', accessToken);
            url.searchParams.set('fields', 'id,name,first_name,last_name,profile_pic,locale,timezone,gender');

            const response = await fetch(url.toString());
            const data = (await response.json()) as FBUserProfileResponse | FBErrorResponse;

            if ('error' in data) {
                this.logger.error('FB user profile error {*}', { error: data.error.message });
                return null;
            }

            return {
                id: data.id,
                name: data.name,
                firstName: data.first_name,
                lastName: data.last_name,
                profilePic: data.profile_pic,
                locale: data.locale,
                timezone: data.timezone,
                gender: data.gender,
            };
        } catch (error) {
            this.logger.error('Error getting user profile {*}', { error });
            return null;
        }
    }

    // =========================================================================
    // Messaging Methods
    // =========================================================================

    /**
     * Send a text message via Facebook Messenger Send API
     */
    async sendMessage(
        pageId: string,
        accessToken: string,
        recipientPsid: string,
        messageText: string,
    ): Promise<FbSendMessageResult> {
        try {
            const url = new URL(`${this.graphApiBaseUrl}/${pageId}/messages`);

            const response = await fetch(url.toString(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    access_token: accessToken,
                    recipient: { id: recipientPsid },
                    messaging_type: 'RESPONSE',
                    message: { text: messageText },
                }),
            });

            const data = (await response.json()) as FBSendMessageResponse | FBErrorResponse;

            if ('error' in data) {
                this.logger.error('FB send message error {*}', { error: data.error.message });
                return {
                    success: false,
                    error: data.error.message,
                };
            }

            return {
                success: true,
                messageId: data.message_id,
                recipientId: data.recipient_id,
            };
        } catch (error) {
            this.logger.error('Error sending message {*}', { error });
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            };
        }
    }

    /**
     * Send typing indicator to a user
     */
    async sendTypingIndicator(
        pageId: string,
        accessToken: string,
        psid: string,
    ): Promise<boolean> {
        try {
            const url = new URL(`${this.graphApiBaseUrl}/${pageId}/messages`);

            const response = await fetch(url.toString(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    access_token: accessToken,
                    recipient: { id: psid },
                    sender_action: 'typing_on',
                }),
            });

            const data = (await response.json()) as { success: boolean } | FBErrorResponse;

            if ('error' in data) {
                this.logger.error('FB typing indicator error {*}', { error: data.error.message });
                return false;
            }

            return data.success === true;
        } catch (error) {
            this.logger.error('Error sending typing indicator {*}', { error });
            return false;
        }
    }

    /**
     * Send sender action (typing indicator, mark seen)
     */
    async sendSenderAction(
        pageId: string,
        accessToken: string,
        recipientPsid: string,
        action: 'typing_on' | 'typing_off' | 'mark_seen',
    ): Promise<boolean> {
        try {
            const url = new URL(`${this.graphApiBaseUrl}/${pageId}/messages`);

            const response = await fetch(url.toString(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    access_token: accessToken,
                    recipient: { id: recipientPsid },
                    sender_action: action,
                }),
            });

            const data = (await response.json()) as { recipient_id: string } | FBErrorResponse;

            if ('error' in data) {
                this.logger.error('FB sender action error {*}', { error: data.error.message });
                return false;
            }

            return true;
        } catch (error) {
            this.logger.error('Error sending sender action {*}', { error });
            return false;
        }
    }

    /**
     * Mark messages as seen
     */
    async markSeen(
        pageId: string,
        accessToken: string,
        recipientPsid: string,
    ): Promise<boolean> {
        return this.sendSenderAction(pageId, accessToken, recipientPsid, 'mark_seen');
    }

    async sendImage(
        pageId: string,
        accessToken: string,
        recipientPsid: string,
        imageUrl: string,
    ): Promise<FbSendMessageResult> {
        try {
            const url = new URL(`${this.graphApiBaseUrl}/${pageId}/messages`);

            const response = await fetch(url.toString(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    access_token: accessToken,
                    recipient: { id: recipientPsid },
                    messaging_type: 'RESPONSE',
                    message: {
                        attachment: {
                            type: 'image',
                            payload: {
                                url: imageUrl,
                                is_reusable: true,
                            },
                        },
                    },
                }),
            });

            const data = (await response.json()) as { message_id: string; recipient_id: string } | { error: { message: string } };

            if ('error' in data) {
                this.logger.error('FB send image error {*}', { error: data.error.message });
                return {
                    success: false,
                    error: data.error.message,
                };
            }

            return {
                success: true,
                messageId: data.message_id,
                recipientId: data.recipient_id,
            };
        } catch (error) {
            this.logger.error('Error sending image {*}', { error });
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            };
        }
    }

    /**
     * Send a video attachment
     */
    async sendVideo(
        pageId: string,
        accessToken: string,
        recipientPsid: string,
        videoUrl: string,
    ): Promise<FbSendMessageResult> {
        try {
            const url = new URL(`${this.graphApiBaseUrl}/${pageId}/messages`);

            const response = await fetch(url.toString(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    access_token: accessToken,
                    recipient: { id: recipientPsid },
                    messaging_type: 'RESPONSE',
                    message: {
                        attachment: {
                            type: 'video',
                            payload: {
                                url: videoUrl,
                                is_reusable: true,
                            },
                        },
                    },
                }),
            });

            const data = (await response.json()) as { message_id: string; recipient_id: string } | { error: { message: string } };

            if ('error' in data) {
                this.logger.error('FB send video error {*}', { error: data.error.message });
                return {
                    success: false,
                    error: data.error.message,
                };
            }

            return {
                success: true,
                messageId: data.message_id,
                recipientId: data.recipient_id,
            };
        } catch (error) {
            this.logger.error('Error sending video {*}', { error });
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            };
        }
    }

    /**
     * Send a file attachment
     */
    async sendFile(
        pageId: string,
        accessToken: string,
        recipientPsid: string,
        fileUrl: string,
    ): Promise<FbSendMessageResult> {
        try {
            const url = new URL(`${this.graphApiBaseUrl}/${pageId}/messages`);

            const response = await fetch(url.toString(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    access_token: accessToken,
                    recipient: { id: recipientPsid },
                    messaging_type: 'RESPONSE',
                    message: {
                        attachment: {
                            type: 'file',
                            payload: {
                                url: fileUrl,
                                is_reusable: true,
                            },
                        },
                    },
                }),
            });

            const data = (await response.json()) as { message_id: string; recipient_id: string } | { error: { message: string } };

            if ('error' in data) {
                this.logger.error('FB send file error {*}', { error: data.error.message });
                return {
                    success: false,
                    error: data.error.message,
                };
            }

            return {
                success: true,
                messageId: data.message_id,
                recipientId: data.recipient_id,
            };
        } catch (error) {
            this.logger.error('Error sending file {*}', { error });
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            };
        }
    }

    /**
     * Upload an attachment to Facebook for reuse
     * Returns the attachment ID that can be used in subsequent messages
     */
    async uploadAttachment(
        pageId: string,
        accessToken: string,
        attachmentUrl: string,
        type: 'image' | 'video' | 'audio' | 'file',
    ): Promise<string | null> {
        try {
            const url = new URL(`${this.graphApiBaseUrl}/${pageId}/message_attachments`);

            const response = await fetch(url.toString(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    access_token: accessToken,
                    message: {
                        attachment: {
                            type,
                            payload: {
                                url: attachmentUrl,
                                is_reusable: true,
                            },
                        },
                    },
                }),
            });

            const data = (await response.json()) as { attachment_id: string } | { error: { message: string } };

            if ('error' in data) {
                this.logger.error('FB upload attachment error {*}', { error: data.error.message });
                return null;
            }

            return data.attachment_id;
        } catch (error) {
            this.logger.error('Error uploading attachment {*}', { error });
            return null;
        }
    }

    // =========================================================================
    // Token Methods (for OAuth)
    // =========================================================================

    /**
     * Exchange authorization code for long-lived token
     */
    async exchangeCodeForLongLivedToken(
        code: string,
        redirectUri: string,
        appId: string,
        appSecret: string,
    ): Promise<FbTokenExchangeResult> {
        try {
            const url = new URL(`${this.graphApiBaseUrl}/oauth/access_token`);
            url.searchParams.set('client_id', appId);
            url.searchParams.set('client_secret', appSecret);
            url.searchParams.set('redirect_uri', redirectUri);
            url.searchParams.set('code', code);

            const response = await fetch(url.toString());
            const data = (await response.json()) as { access_token: string; expires_in?: number } | FBErrorResponse;

            if ('error' in data) {
                return { error: data.error.message };
            }

            // If we got a short-lived token, exchange for long-lived
            if (data.expires_in) {
                const longLivedUrl = new URL(`${this.graphApiBaseUrl}/oauth/access_token`);
                longLivedUrl.searchParams.set('grant_type', 'fb_exchange_token');
                longLivedUrl.searchParams.set('client_id', appId);
                longLivedUrl.searchParams.set('client_secret', appSecret);
                longLivedUrl.searchParams.set('fb_exchange_token', data.access_token);

                const longLivedResponse = await fetch(longLivedUrl.toString());
                const longLivedData = (await longLivedResponse.json()) as FBLongLivedTokenResponse | FBErrorResponse;

                if ('error' in longLivedData) {
                    return { error: longLivedData.error.message };
                }

                return {
                    accessToken: longLivedData.access_token,
                    expiresIn: longLivedData.expires_in,
                };
            }

            return {
                accessToken: data.access_token,
                expiresIn: data.expires_in,
            };
        } catch (error) {
            return { error: error instanceof Error ? error.message : 'Unknown error' };
        }
    }

    /**
     * Debug/validate an access token
     */
    async debugToken(
        accessToken: string,
        appId: string,
        appSecret: string,
    ): Promise<FbTokenDebugResult> {
        try {
            const url = new URL(`${this.graphApiBaseUrl}/debug_token`);
            url.searchParams.set('input_token', accessToken);
            url.searchParams.set('access_token', `${appId}|${appSecret}`);

            const response = await fetch(url.toString());
            const data = (await response.json()) as {
                data: {
                    is_valid: boolean;
                    expires_at?: number;
                    scopes?: string[];
                };
            } | FBErrorResponse;

            if ('error' in data) {
                return { isValid: false, error: data.error.message };
            }

            return {
                isValid: data.data.is_valid,
                expiresAt: data.data.expires_at,
                scopes: data.data.scopes,
            };
        } catch (error) {
            return { isValid: false, error: error instanceof Error ? error.message : 'Unknown error' };
        }
    }
}
