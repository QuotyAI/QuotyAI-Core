/**
 * Shared webhook processor types for omnichannel integrations
 */

import type { QueueMetrics, QueueStatus } from '../services/omnichannel/shared/event-queue.service.js';
import type { IdempotencyMetrics } from '../services/omnichannel/shared/idempotency.service.js';
import type { RateLimiterStatsByPreset } from './rate-limiter.schema.js';

/**
 * Telegram Webhook Processor Metrics
 */
export interface TelegramWebhookProcessorMetrics {
  queue: QueueMetrics;
  idempotency: IdempotencyMetrics;
  rateLimiter: RateLimiterStatsByPreset;
}

/**
 * Telegram Webhook Processor Health Status
 */
export interface TelegramWebhookProcessorHealthStatus {
  queue: QueueStatus;
  healthy: boolean;
}

/**
 * Facebook Webhook Processor Metrics
 */
export interface FacebookWebhookProcessorMetrics {
  queue: QueueMetrics;
  idempotency: IdempotencyMetrics;
  rateLimiter: RateLimiterStatsByPreset;
}

/**
 * Facebook Webhook Processor Health Status
 */
export interface FacebookWebhookProcessorHealthStatus {
  queue: QueueStatus;
  healthy: boolean;
}

/**
 * Generic webhook processor metrics (for unified return types)
 */
export interface WebhookProcessorMetrics {
  telegram?: TelegramWebhookProcessorMetrics;
  facebook?: FacebookWebhookProcessorMetrics;
}

/**
 * Generic webhook processor health status (for unified return types)
 */
export interface WebhookProcessorHealthStatus {
  telegram?: TelegramWebhookProcessorHealthStatus;
  facebook?: FacebookWebhookProcessorHealthStatus;
}
