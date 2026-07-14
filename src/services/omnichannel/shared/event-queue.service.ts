import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { InboxBridgeType, NativeInboxChannelType, StatelessApiChannelType, UnifiedInboxChannelType } from '../../../schemas/enums.schema.js';
import { ChannelIdentifier } from '../../../schemas/omnichannel/native-inbox-common.schema.js';
import { VoiceInboxChannelType } from '../../../schemas/enums.schema.js';
import { ObjectId } from 'mongodb';
/**
 * Event types that can be queued (channel-agnostic)
 */
export enum QueuedEventType {
    // Message events
    MESSAGE = 'message',
    EDITED_MESSAGE = 'edited_message',

    // Interactive events
    POSTBACK = 'postback',
    CALLBACK_QUERY = 'callback_query',
    QUICK_REPLY = 'quick_reply',

    // Status events
    DELIVERY = 'delivery',
    READ = 'read',
    MESSAGE_SUCCESSFUL_PAYMENT = 'message_successful_payment',

    // Channel-specific events
    OPTIN = 'optin',
    REFERRAL = 'referral',
    CHANNEL_POST = 'channel_post',
    EDITED_CHANNEL_POST = 'edited_channel_post',
    BUSINESS_CONNECTION = 'business_connection',
    BUSINESS_MESSAGE = 'business_message',
    EDITED_BUSINESS_MESSAGE = 'edited_business_message',
    DELETED_BUSINESS_MESSAGES = 'deleted_business_messages',
    MESSAGE_REACTION = 'message_reaction',
    MESSAGE_REACTION_COUNT = 'message_reaction_count',
    INLINE_QUERY = 'inline_query',
    CHOSEN_INLINE_RESULT = 'chosen_inline_result',
    SHIPPING_QUERY = 'shipping_query',
    PRE_CHECKOUT_QUERY = 'pre_checkout_query',
    PURCHASED_PAID_MEDIA = 'purchased_paid_media',
    POLL = 'poll',
    POLL_ANSWER = 'poll_answer',
    MY_CHAT_MEMBER = 'my_chat_member',
    CHAT_MEMBER = 'chat_member',
    CHAT_JOIN_REQUEST = 'chat_join_request',
    CHAT_BOOST = 'chat_boost',
    REMOVED_CHAT_BOOST = 'removed_chat_boost',
}

/**
 * Event priority levels
 */
export enum EventPriority {
    HIGH = 0,    // User messages, callback queries, postbacks
    NORMAL = 1,  // Delivery confirmations, optins, referrals
    LOW = 2,     // Read receipts, edited messages
}

/**
 * Queued event interface (channel-agnostic)
 */
export interface QueuedEvent<T = any> {
    id: string;
    type: QueuedEventType;
    channel: UnifiedInboxChannelType;
    identifiers: ChannelIdentifier;
    payload: T;
    timestamp: Date;
    retryCount: number;
    priority: EventPriority;
    tenantId: ObjectId;
    createdAt: Date;
}

/**
 * Event processing result
 */
export interface EventProcessingResult {
    success: boolean;
    error?: string;
    retryable: boolean;
}

/**
 * Event handler function type
 */
export type EventHandler<T = any> = (event: QueuedEvent<T>) => Promise<EventProcessingResult>;

/**
 * Queue metrics
 */
export interface QueueMetrics {
    queued: number;
    processed: number;
    failed: number;
    retried: number;
    queueLength: number;
    isProcessing: boolean;
}

/**
 * Queue status for health checks
 */
export interface QueueStatus {
    healthy: boolean;
    queueLength: number;
    isProcessing: boolean;
    message: string;
}

/**
 * Event Queue Configuration Service
 * 
 * Provides configuration options for the event queue with sensible defaults.
 * Can be extended to load configuration from environment variables or config files.
 */
@injectable()
export class EventQueueConfigService {
    readonly maxRetries = 3;
    readonly retryDelayMs = 5000;
    readonly maxConcurrent = 5;
    readonly processingIntervalMs = 100;
    readonly healthyThreshold = 1000;
}

/**
 * Configuration options for the event queue
 */
export interface EventQueueConfig {
    maxRetries?: number;
    retryDelayMs?: number;
    maxConcurrent?: number;
    processingIntervalMs?: number;
    healthyThreshold?: number;
}

/**
 * Unified Event Queue Service
 * 
 * Channel-agnostic in-memory event queue for processing webhook events asynchronously.
 * Supports multiple channels (Facebook, Telegram, Chatwoot, etc.) with priority-based processing.
 * 
 * Features:
 * - Priority-based event processing (HIGH, NORMAL, LOW)
 * - Automatic retry with exponential backoff
 * - Concurrent processing with configurable limits
 * - Per-channel event handlers
 * - Comprehensive metrics and health monitoring
 * 
 * NOTE: This is an in-memory implementation. For production with multiple
 * server instances, consider using Redis-based queue or external message broker.
 */
@injectable()
export class UnifiedEventQueueService {
    private readonly logger = getLogger(UnifiedEventQueueService.name);

    // Configuration with defaults
    private readonly config: Required<EventQueueConfig>;

    // Priority queue - lower number = higher priority
    private queue: QueuedEvent[] = [];

    // Processing state
    private isProcessing = false;
    private currentProcessing = 0;

    // Event handlers registry - keyed by channel and event type
    private handlers: Map<string, EventHandler> = new Map();

    // Metrics per channel
    private channelMetrics: Map<UnifiedInboxChannelType, {
        queued: number;
        processed: number;
        failed: number;
        retried: number;
    }> = new Map();

    // Global metrics
    private globalMetrics = {
        queued: 0,
        processed: 0,
        failed: 0,
        retried: 0,
    };

    constructor(private readonly configService: EventQueueConfigService) {
        // Build config from service with defaults
        this.config = {
            maxRetries: this.configService.maxRetries,
            retryDelayMs: this.configService.retryDelayMs,
            maxConcurrent: this.configService.maxConcurrent,
            processingIntervalMs: this.configService.processingIntervalMs,
            healthyThreshold: this.configService.healthyThreshold,
        };

        // Initialize metrics for all channels
        Object.values(NativeInboxChannelType).forEach(channel => {
            this.channelMetrics.set(channel, {
                queued: 0,
                processed: 0,
                failed: 0,
                retried: 0,
            });
        });
        Object.values(InboxBridgeType).forEach(channel => {
            this.channelMetrics.set(channel, {
                queued: 0,
                processed: 0,
                failed: 0,
                retried: 0,
            });
        });
        Object.values(VoiceInboxChannelType).forEach(channel => {
            this.channelMetrics.set(channel, {
                queued: 0,
                processed: 0,
                failed: 0,
                retried: 0,
            });
        });
        Object.values(StatelessApiChannelType).forEach(channel => {
            this.channelMetrics.set(channel, {
                queued: 0,
                processed: 0,
                failed: 0,
                retried: 0,
            });
        });

        // Start the processing loop
        this.startProcessingLoop();
    }

    /**
     * Register an event handler for a specific channel and event type
     * @param channel - The channel type
     * @param type - Event type to handle
     * @param handler - Handler function
     */
    registerHandler<T = any>(
        channel: UnifiedInboxChannelType,
        type: QueuedEventType,
        handler: EventHandler<T>
    ): void {
        const key = this.getHandlerKey(channel, type);
        this.handlers.set(key, handler as EventHandler);
        this.logger.info(`Registered handler for ${channel}:${type}`);
    }

    /**
     * Unregister an event handler
     * @param channel - The channel type
     * @param type - Event type to unregister
     */
    unregisterHandler(channel: UnifiedInboxChannelType, type: QueuedEventType): void {
        const key = this.getHandlerKey(channel, type);
        this.handlers.delete(key);
        this.logger.info(`Unregistered handler for ${channel}:${type}`);
    }

    /**
     * Add an event to the queue
     * @param channel - The channel type
     * @param type - Event type
     * @param identifiers - Channel-specific identifiers
     * @param payload - Event payload
     * @param priority - Event priority (default: NORMAL)
     * @param tenantId - Optional tenant ID
     * @returns Event ID
     */
    enqueue<T = any>(
        channel: UnifiedInboxChannelType,
        type: QueuedEventType,
        identifiers: ChannelIdentifier,
        payload: T,
        priority: EventPriority = EventPriority.NORMAL,
        tenantId: ObjectId
    ): string {
        this.logger.debug(`enqueue called: ${channel}:${type}, identifier: ${identifiers.identifier}, tenantId: ${tenantId}`);
        
        const event: QueuedEvent<T> = {
            id: this.generateEventId(channel),
            type,
            channel,
            identifiers,
            payload,
            timestamp: new Date(),
            retryCount: 0,
            priority,
            tenantId,
            createdAt: new Date(),
        };

        // Insert into queue maintaining priority order
        this.insertByPriority(event);

        // Update metrics
        this.globalMetrics.queued++;
        const channelMetric = this.channelMetrics.get(channel);
        if (channelMetric) {
            channelMetric.queued++;
        }

        this.logger.debug(`Event enqueued: ${event.id}, queue length: ${this.queue.length}`);
        this.logger.debug(
            `Enqueued ${channel}:${type} event ${event.id} ` +
            `with priority ${priority} for sender ${identifiers.identifier}`
        );

        // Trigger processing if not already running
        if (!this.isProcessing) {
            this.processQueue();
        }

        return event.id;
    }

    /**
     * Process events from the queue
     */
    async processQueue(): Promise<void> {
        if (this.isProcessing || this.queue.length === 0) {
            return;
        }

        this.isProcessing = true;

        try {
            while (this.queue.length > 0 && this.currentProcessing < this.config.maxConcurrent) {
                const event = this.queue.shift();
                if (!event) continue;

                this.currentProcessing++;

                // Process event asynchronously
                this.processEvent(event).finally(() => {
                    this.currentProcessing--;
                });
            }
        } finally {
            this.isProcessing = false;
        }
    }

    /**
     * Process a single event
     */
    private async processEvent<T>(event: QueuedEvent<T>): Promise<EventProcessingResult> {
        this.logger.debug(`processEvent called: ${event.id}, type: ${event.channel}:${event.type}`);
        
        const key = this.getHandlerKey(event.channel, event.type);
        const handler = this.handlers.get(key);

        if (!handler) {
            this.logger.debug(`No handler registered for ${event.channel}:${event.type}`);
            this.logger.warn(`No handler registered for ${event.channel}:${event.type}`);
            this.updateMetrics(event.channel, 'failed');
            return {
                success: false,
                error: `No handler registered for ${event.channel}:${event.type}`,
                retryable: false,
            };
        }

        try {
            this.logger.debug(`Processing event ${event.id}...`);
            this.logger.debug(
                `Processing ${event.channel}:${event.type} event ${event.id} ` +
                `for sender ${event.identifiers.identifier}`
            );

            const result = await handler(event);

            if (result.success) {
                this.logger.debug(`Event ${event.id} processed successfully`);
                this.updateMetrics(event.channel, 'processed');
                this.logger.debug(`Successfully processed event ${event.id}`);
            } else {
                await this.handleFailedEvent(event, result);
            }

            return result;
        } catch (error) {
            this.logger.error('Event failed with error {*}', { eventId: event.id, error });
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            const result: EventProcessingResult = {
                success: false,
                error: errorMessage,
                retryable: true,
            };
            await this.handleFailedEvent(event, result);
            return result;
        }
    }

    /**
     * Get current queue metrics (global or per-channel)
     */
    getMetrics(channel?: UnifiedInboxChannelType): QueueMetrics {
        if (channel) {
            const channelMetric = this.channelMetrics.get(channel);
            return {
                ...(channelMetric || { queued: 0, processed: 0, failed: 0, retried: 0 }),
                queueLength: this.getChannelQueueLength(channel),
                isProcessing: this.isProcessing,
            };
        }

        return {
            ...this.globalMetrics,
            queueLength: this.queue.length,
            isProcessing: this.isProcessing,
        };
    }

    /**
     * Get queue status for health checks
     */
    getQueueStatus(channel?: UnifiedInboxChannelType): QueueStatus {
        const queueLength = channel ? this.getChannelQueueLength(channel) : this.queue.length;
        const isHealthy = queueLength < this.config.healthyThreshold;

        return {
            healthy: isHealthy,
            queueLength,
            isProcessing: this.isProcessing,
            message: isHealthy
                ? 'Queue is healthy'
                : `Queue backlog: ${queueLength} events`,
        };
    }

    /**
     * Get all channel metrics
     */
    getAllChannelMetrics(): Map<UnifiedInboxChannelType, QueueMetrics> {
        const result = new Map<UnifiedInboxChannelType, QueueMetrics>();

        Object.values(NativeInboxChannelType).forEach(channel => {
            result.set(channel, this.getMetrics(channel));
        });
        Object.values(InboxBridgeType).forEach(channel => {
            result.set(channel, this.getMetrics(channel));
        });
        Object.values(StatelessApiChannelType).forEach(channel => {
            result.set(channel, this.getMetrics(channel));
        });
        Object.values(VoiceInboxChannelType).forEach(channel => {
            result.set(channel, this.getMetrics(channel));
        });

        return result;
    }

    /**
     * Clear all events from the queue (use with caution)
     */
    clearQueue(channel?: UnifiedInboxChannelType): void {
        if (channel) {
            const count = this.queue.filter(e => e.channel === channel).length;
            this.queue = this.queue.filter(e => e.channel !== channel);
            this.logger.warn(`Cleared ${count} ${channel} events from queue`);
        } else {
            const count = this.queue.length;
            this.queue = [];
            this.logger.warn(`Cleared all ${count} events from queue`);
        }
    }

    /**
     * Reset metrics for a channel or globally
     */
    resetMetrics(channel?: UnifiedInboxChannelType): void {
        if (channel) {
            this.channelMetrics.set(channel, {
                queued: 0,
                processed: 0,
                failed: 0,
                retried: 0,
            });
            this.logger.info(`Reset metrics for ${channel}`);
        } else {
            this.globalMetrics = {
                queued: 0,
                processed: 0,
                failed: 0,
                retried: 0,
            };
            Object.values(NativeInboxChannelType).forEach(channel => {
                this.channelMetrics.set(channel, {
                    queued: 0,
                    processed: 0,
                    failed: 0,
                    retried: 0,
                });
            });
            Object.values(InboxBridgeType).forEach(channel => {
                this.channelMetrics.set(channel, {
                    queued: 0,
                    processed: 0,
                    failed: 0,
                    retried: 0,
                });
            });
            Object.values(VoiceInboxChannelType).forEach(channel => {
                this.channelMetrics.set(channel, {
                    queued: 0,
                    processed: 0,
                    failed: 0,
                    retried: 0,
                });
            });
            Object.values(StatelessApiChannelType).forEach(channel => {
                this.channelMetrics.set(channel, {
                    queued: 0,
                    processed: 0,
                    failed: 0,
                    retried: 0,
                });
            });
            this.logger.info('Reset all metrics');
        }
    }

    /**
     * Get handler key for registry
     */
    private getHandlerKey(channel: UnifiedInboxChannelType, type: QueuedEventType): string {
        return `${channel}:${type}`;
    }

    /**
     * Get queue length for a specific channel
     */
    private getChannelQueueLength(channel: UnifiedInboxChannelType): number {
        return this.queue.filter(e => e.channel === channel).length;
    }

    /**
     * Insert event into queue maintaining priority order (FIFO within same priority)
     */
    private insertByPriority(event: QueuedEvent): void {
        // Find insertion point - maintain priority order, FIFO within same priority
        let insertIndex = this.queue.length;

        for (let i = 0; i < this.queue.length; i++) {
            if (event.priority < this.queue[i].priority) {
                insertIndex = i;
                break;
            }
        }

        this.queue.splice(insertIndex, 0, event);
    }

    /**
     * Start the background processing loop
     */
    private startProcessingLoop(): void {
        setInterval(() => {
            if (this.queue.length > 0 && !this.isProcessing) {
                this.processQueue();
            }
        }, this.config.processingIntervalMs);
    }

    /**
     * Handle a failed event - retry or discard
     */
    private async handleFailedEvent<T>(
        event: QueuedEvent<T>,
        result: EventProcessingResult
    ): Promise<void> {
        if (result.retryable && event.retryCount < this.config.maxRetries) {
            // Retry with exponential backoff
            event.retryCount++;
            const delay = this.config.retryDelayMs * Math.pow(2, event.retryCount - 1);

            this.logger.warn(
                `Event ${event.id} failed, retrying (${event.retryCount}/${this.config.maxRetries}) ` +
                `after ${delay}ms: ${result.error}`
            );

            this.updateMetrics(event.channel, 'retried');

            // Re-queue with delay
            setTimeout(() => {
                this.insertByPriority(event);
            }, delay);
        } else {
            // Max retries reached or non-retryable error
            this.updateMetrics(event.channel, 'failed');
            this.logger.error('Event failed permanently after retries {*}', { eventId: event.id, retryCount: event.retryCount, error: result.error });

            // Send to dead letter queue
            await this.sendToDeadLetterQueue(event, result.error);
        }
    }

    /**
     * Send failed event to dead letter queue
     * This will be handled by the UnifiedDLQService
     */
    private async sendToDeadLetterQueue<T>(event: QueuedEvent<T>, error?: string): Promise<void> {
        try {
            // Import dynamically to avoid circular dependency
            const { UnifiedDLQService } = await import('./dlq.service.js');

            this.logger.error('DEAD LETTER QUEUE: Event failed permanently {*}', {
                eventId: event.id,
                channel: event.channel,
                eventType: event.type,
                identifiers: event.identifiers,
                tenantId: event.tenantId,
                retryCount: event.retryCount,
                error,
                payload: event.payload,
                failedAt: new Date(),
            });
        } catch (dlqError) {
            this.logger.error('Failed to add event to DLQ {*}', { error: dlqError });
        }
    }

    /**
     * Update metrics for a channel
     */
    private updateMetrics(
        channel: UnifiedInboxChannelType,
        action: 'processed' | 'failed' | 'retried'
    ): void {
        this.globalMetrics[action]++;
        const channelMetric = this.channelMetrics.get(channel);
        if (channelMetric) {
            channelMetric[action]++;
        }
    }

    /**
     * Generate unique event ID
     */
    private generateEventId(channel: UnifiedInboxChannelType): string {
        const prefix = channel.substring(0, 2).toLowerCase();
        return `${prefix}_evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
}
