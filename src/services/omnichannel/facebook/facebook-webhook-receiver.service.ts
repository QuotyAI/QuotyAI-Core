import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import crypto from 'crypto';
import { ObjectId } from 'mongodb';
import {
    FacebookWebhookBody,
    FacebookWebhookMessaging
} from '../../../schemas/omnichannel/facebook.schema.js';
import { ConversationStorage } from '../../../storage/omnichannel/conversation-storage.js';
import { env } from '../../../config/env.config.js';
import { FacebookChannelLifecycleService } from './facebook-channel-lifecycle.service.js';
import { FacebookConversationWorkflowService } from './facebook-conversation-workflow.service.js';
import {
    UnifiedEventQueueService,
    QueuedEventType,
    EventPriority,
    QueuedEvent,
} from '../shared/event-queue.service.js';
import { IdempotencyService } from '../shared/idempotency.service.js';
import { RateLimiterService } from '../../rate-limiter.service.js';
import {
  FacebookWebhookProcessorMetrics,
  FacebookWebhookProcessorHealthStatus,
} from '../../../schemas/webhook-processor.schema.js';
import {
    NativeInboxChannelType,
} from '../../../schemas/enums.schema.js';

@injectable()
export class FacebookWebhookReceiverService {
    private readonly logger = getLogger(FacebookWebhookReceiverService.name);
    private readonly appSecret: string;
    private readonly webhookVerifyToken: string;

    constructor(
        private readonly conversationStorage: ConversationStorage,
        private readonly facebookChannelLifecycleService: FacebookChannelLifecycleService,
        private readonly facebookConversationWorkflowService: FacebookConversationWorkflowService,
        private readonly unifiedEventQueueService: UnifiedEventQueueService,
        private readonly idempotencyService: IdempotencyService,
        private readonly rateLimiterService: RateLimiterService,
    ) {
        this.appSecret = env('FB_APP_SECRET');
        this.webhookVerifyToken = env('FB_WEBHOOK_VERIFY_TOKEN');

        this.registerEventHandlers();
    }

    private registerEventHandlers(): void {
        this.unifiedEventQueueService.registerHandler(NativeInboxChannelType.FACEBOOK, QueuedEventType.MESSAGE, async (event) => {
            const result = await this.handleQueuedMessageEvent(event);
            return { success: result, retryable: !result };
        });

        this.unifiedEventQueueService.registerHandler(NativeInboxChannelType.FACEBOOK, QueuedEventType.DELIVERY, async (event) => {
            try {
                const payload = event.payload;
                if (!event.tenantId) {
                    return { success: false, retryable: false };
                }
                await this.facebookConversationWorkflowService.processDeliveryEvent(
                    payload.recipient.id,
                    payload.sender.id,
                    payload.delivery!.mids || [],
                    event.tenantId,
                    event.timestamp
                );
                return { success: true, retryable: false };
            } catch (error) {
                return { success: false, retryable: true };
            }
        });

        this.unifiedEventQueueService.registerHandler(NativeInboxChannelType.FACEBOOK, QueuedEventType.READ, async (event) => {
            try {
                const payload = event.payload;
                if (!event.tenantId) {
                    return { success: false, retryable: false };
                }
                await this.facebookConversationWorkflowService.processReadEvent(
                    payload.recipient.id,
                    payload.sender.id,
                    payload.read!.mids || [],
                    payload.read!.watermark,
                    event.timestamp,
                    event.tenantId
                );
                return { success: true, retryable: false };
            } catch (error) {
                return { success: false, retryable: true };
            }
        });

        this.logger.info('Registered Facebook webhook event handlers with queue');
    }

    private async handleQueuedMessageEvent(event: QueuedEvent<FacebookWebhookMessaging>): Promise<boolean> {
        const payload = event.payload;
        const messageId = payload.message?.mid;
        const pageId = payload.recipient.id;
        const senderId = payload.sender.id;

        if (messageId && this.idempotencyService.isProcessed(messageId)) {
            this.logger.debug(`Skipping duplicate message: ${messageId}`);
            return true;
        }

        try {
            await this.facebookConversationWorkflowService.processIncomingMessage(
                pageId,
                senderId,
                payload.message!,
                event.tenantId,
                event.timestamp
            );

            if (messageId) {
                this.idempotencyService.markProcessed(messageId);
            }

            return true;
        } catch (error) {
            this.logger.error('Error handling queued message {*}', { error });
            return false;
        }
    }

    verifyWebhookSignature(signature: string, body: string): boolean {
        if (!signature || !this.appSecret) {
            this.logger.warn('Webhook signature verification skipped: missing signature or app secret');
            return false;
        }

        try {
            const signatureHash = signature.replace('sha256=', '');
            const expectedHash = crypto
                .createHmac('sha256', this.appSecret)
                .update(body)
                .digest('hex');

            const signatureBuffer = Buffer.from(signatureHash, 'hex');
            const expectedBuffer = Buffer.from(expectedHash, 'hex');

            if (signatureBuffer.length !== expectedBuffer.length) {
                this.logger.warn('Webhook signature verification failed: length mismatch');
                return false;
            }

            const isValid = crypto.timingSafeEqual(signatureBuffer, expectedBuffer);
            if (!isValid) {
                this.logger.warn('Webhook signature verification failed: hash mismatch');
            }
            return isValid;
        } catch (error) {
            this.logger.error('Webhook signature verification error {*}', { error });
            return false;
        }
    }

    verifyWebhookChallenge(mode: string, token: string, challenge: string): string | null {
        if (mode === 'subscribe' && token === this.webhookVerifyToken) {
            this.logger.info('Webhook verified successfully');
            return challenge;
        }
        this.logger.warn(`Webhook verification failed: mode=${mode}, token=${token}`);
        return null;
    }

    async handleWebhookEvent(body: FacebookWebhookBody): Promise<void> {
        if (body.object !== 'page') {
            this.logger.warn(`Received non-page webhook object: ${body.object}`);
            return;
        }

        for (const entry of body.entry) {
            const pageId = entry.id;

            // Get inbox to retrieve tenantId for updateLastWebhookReceived
            const inbox = await this.facebookChannelLifecycleService.getInboxByPageId(pageId);
            if (inbox) {
                await this.updateLastWebhookReceived(pageId, inbox.tenantId);
            }

            if (entry.messaging) {
                for (const event of entry.messaging) {
                    await this.processMessagingEvent(pageId, event);
                }
            }
        }
    }

    private async processMessagingEvent(
        pageId: string,
        event: FacebookWebhookMessaging,
    ): Promise<void> {
        const senderId = event.sender.id;
        const timestamp = new Date(event.timestamp);

        if (event.message?.is_echo) {
            this.logger.debug(`Skipping echo message from page ${pageId}`);
            return;
        }

        let eventType: QueuedEventType;
        let priority: EventPriority;

        if (event.message) {
            eventType = QueuedEventType.MESSAGE;
            priority = EventPriority.HIGH;
        } else if (event.delivery) {
            eventType = QueuedEventType.DELIVERY;
            priority = EventPriority.NORMAL;
        } else if (event.read) {
            eventType = QueuedEventType.READ;
            priority = EventPriority.LOW;
        } else {
            this.logger.warn(`Unknown event type from ${senderId}`);
            return;
        }

        if (event.message?.mid && this.idempotencyService.isProcessed(event.message.mid)) {
            this.logger.debug(`Skipping duplicate event: ${event.message.mid}`);
            return;
        }

        const inbox = await this.facebookChannelLifecycleService.getInboxByPageId(pageId);
        if (!inbox) {
            this.logger.error('No inbox found for page, cannot process event {*}', { pageId, senderId });
            return;
        }
            
        const rateLimitResult = this.rateLimiterService.checkResourceLimit(
            'facebook',
            pageId,
            inbox.tenantId
        );

        if (!rateLimitResult.allowed) {
            this.logger.warn(`Rate limit exceeded for page ${pageId}: ${rateLimitResult.reason}`);
            return;
        }

        const concurrentSlot = this.rateLimiterService.acquireConcurrentSlot('facebook', pageId);
        if (!concurrentSlot.allowed) {
            this.logger.warn(`Concurrent request limit exceeded for page ${pageId}`);
            return;
        }

        setImmediate(() => concurrentSlot.release());

        this.unifiedEventQueueService.enqueue(
            NativeInboxChannelType.FACEBOOK,
            eventType,
            {
                channel: NativeInboxChannelType.FACEBOOK,
                identifier: senderId,
                metadata: { pageId },
            },
            event,
            priority,
            inbox.tenantId
        );

        this.logger.debug(`Queued ${eventType} event from ${senderId} with priority ${priority}`);
    }

    private async updateLastWebhookReceived(pageId: string, tenantId: ObjectId): Promise<void> {
        try {
            await this.conversationStorage.updateInboxLastWebhookReceived(tenantId, NativeInboxChannelType.FACEBOOK, pageId);
        } catch (error) {
            this.logger.error('Error updating last webhook received {*}', { error });
        }
    }

    getMetrics(): FacebookWebhookProcessorMetrics {
        return {
            queue: this.unifiedEventQueueService.getMetrics(),
            idempotency: this.idempotencyService.getMetrics(),
            rateLimiter: this.rateLimiterService.getStats(),
        };
    }

    getHealthStatus(): FacebookWebhookProcessorHealthStatus {
        const queueStatus = this.unifiedEventQueueService.getQueueStatus();
        return {
            queue: queueStatus,
            healthy: queueStatus.healthy,
        };
    }
}
