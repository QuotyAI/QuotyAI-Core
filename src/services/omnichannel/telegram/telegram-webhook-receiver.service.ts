import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import crypto from 'crypto';
import {
  TelegramUpdate,
  TelegramSuccessfulPayment,
} from '../../../schemas/omnichannel/telegram.schema.js';
import { TelegramChannelLifecycleService } from './telegram-channel-lifecycle.service.js';
import { TelegramConversationWorkflowService } from './telegram-conversation-workflow.service.js';
import { TelegramSdkService } from './telegram-sdk.service.js';
import { IdempotencyService } from '../shared/idempotency.service.js';
import { UnifiedEventQueueService, EventPriority, QueuedEventType, QueuedEvent } from '../shared/event-queue.service.js';
import { RateLimiterService } from '../../rate-limiter.service.js';
import { NativeInboxChannelType } from '../../../schemas/enums.schema.js';

import {
  TelegramWebhookProcessorMetrics,
  TelegramWebhookProcessorHealthStatus,
} from '../../../schemas/webhook-processor.schema.js';

@injectable()
export class TelegramWebhookReceiverService {
  private readonly logger = getLogger(TelegramWebhookReceiverService.name);

  constructor(
    private readonly channelLifecycleService: TelegramChannelLifecycleService,
    private readonly conversationService: TelegramConversationWorkflowService,
    private readonly eventQueueService: UnifiedEventQueueService,
    private readonly idempotencyService: IdempotencyService,
    private readonly rateLimiterService: RateLimiterService,
  ) {
    this.registerEventHandlers();
  }

  private registerEventHandlers(): void {
    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.MESSAGE,
      async (event) => {
        const result = await this.handleQueuedMessageEvent(event);
        return { success: result, retryable: !result };
      },
    );
    
    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.EDITED_MESSAGE,
      async (event) => {
        try {
          if (!event.tenantId) {
            return { success: false, retryable: false };
          }
          await this.conversationService.processEditedMessage(
            event.payload.message!,
            event.tenantId,
          );
          return { success: true, retryable: false };
        } catch (error) {
          return { success: false, retryable: true };
        }
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.BUSINESS_MESSAGE,
      async (event) => {
        try {
          if (!event.tenantId) {
            return { success: false, retryable: false };
          }

          await this.conversationService.processIncomingMessage(
            event.identifiers.identifier,
            event.payload.message!,
            event.tenantId,
            event.payload.updateId,
          );
          return { success: true, retryable: false };
        } catch (error) {
          return { success: false, retryable: true };
        }
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.CHANNEL_POST,
      async (event) => {
        this.logger.debug(`Channel post event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.EDITED_BUSINESS_MESSAGE,
      async (event) => {
        try {
          if (!event.tenantId) {
            return { success: false, retryable: false };
          }
          await this.conversationService.processEditedMessage(
            event.payload.message!,
            event.tenantId,
          );
          return { success: true, retryable: false };
        } catch (error) {
          return { success: false, retryable: true };
        }
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.EDITED_CHANNEL_POST,
      async (event) => {
        this.logger.debug(`Edited channel post event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.MESSAGE_REACTION,
      async (event) => {
        this.logger.debug(`Message reaction event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.MESSAGE_REACTION_COUNT,
      async (event) => {
        this.logger.debug(`Message reaction count event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.INLINE_QUERY,
      async (event) => {
        this.logger.debug(`Inline query event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.CHOSEN_INLINE_RESULT,
      async (event) => {
        this.logger.debug(`Chosen inline result event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.PURCHASED_PAID_MEDIA,
      async (event) => {
        this.logger.debug(`Purchased paid media event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.POLL,
      async (event) => {
        this.logger.debug(`Poll event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.POLL_ANSWER,
      async (event) => {
        this.logger.debug(`Poll answer event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.MY_CHAT_MEMBER,
      async (event) => {
        this.logger.debug(`My chat member event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.CHAT_MEMBER,
      async (event) => {
        this.logger.debug(`Chat member event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.CHAT_JOIN_REQUEST,
      async (event) => {
        this.logger.debug(`Chat join request event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.CHAT_BOOST,
      async (event) => {
        this.logger.debug(`Chat boost event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.REMOVED_CHAT_BOOST,
      async (event) => {
        this.logger.debug(`Removed chat boost event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.DELETED_BUSINESS_MESSAGES,
      async (event) => {
        this.logger.debug(`Deleted business messages event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.SHIPPING_QUERY,
      async (event) => {
        this.logger.debug(`Shipping query event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.PRE_CHECKOUT_QUERY,
      async (event) => {
        this.logger.debug(`Pre-checkout query event received: ${JSON.stringify(event.payload)}`);
        return { success: true, retryable: false };
      },
    );

    this.eventQueueService.registerHandler(
      NativeInboxChannelType.TELEGRAM,
      QueuedEventType.MESSAGE_SUCCESSFUL_PAYMENT,
      async (event) => {
        try {
          if (!event.tenantId) {
            return { success: false, retryable: false };
          }

          const payload = event.payload as {
            message_successful_payment?: TelegramSuccessfulPayment;
            message_id?: number;
          };

          const payment = payload.message_successful_payment;
          const messageId = payload.message_id;

          if (!payment || !messageId) {
            this.logger.warn('Missing payment or message_id in MESSAGE_SUCCESSFUL_PAYMENT event');
            return { success: false, retryable: false };
          }

          const success = await this.conversationService.addEventToMessage(
            messageId.toString(),
            event.tenantId,
            QueuedEventType.MESSAGE_SUCCESSFUL_PAYMENT,
            {
              currency: payment.currency,
              total_amount: payment.total_amount,
              invoice_payload: payment.invoice_payload,
              telegram_payment_charge_id: payment.telegram_payment_charge_id,
              provider_payment_charge_id: payment.provider_payment_charge_id,
              shipping_option_id: payment.shipping_option_id,
              order_info: payment.order_info,
            },
            messageId,
          );

          if (success) {
            this.logger.info(`Successfully processed payment for message ${messageId}`);
          } else {
            this.logger.warn(`Message ${messageId} not found for payment event`);
          }

          return { success: true, retryable: false };
        } catch (error) {
          this.logger.error('Error processing MESSAGE_SUCCESSFUL_PAYMENT {*}', { error });
          return { success: false, retryable: true };
        }
      },
    );

    this.logger.info('Registered all Telegram webhook event handlers with queue');
  }

  private async handleQueuedMessageEvent(event: QueuedEvent<Record<string, unknown>>): Promise<boolean> {
    const payload = event.payload as {
      message?: {
        message_id?: number
        successful_payment?: TelegramSuccessfulPayment
      };
      updateId?: number
    };
    const messageId = payload?.message?.message_id;
    const successfulPayment = payload?.message?.successful_payment;
    const updateId = payload?.updateId;

    if (messageId && this.idempotencyService.isProcessed(messageId.toString())) {
      this.logger.debug(`Skipping duplicate message: ${messageId}`);
      return true;
    }

    try {
      if (payload?.message) {
        await this.conversationService.processIncomingMessage(
          event.identifiers.identifier,
          payload.message as never,
          event.tenantId,
          updateId,
        );

        if (successfulPayment && messageId) {
          await this.conversationService.addEventToMessage(
            messageId.toString(),
            event.tenantId,
            QueuedEventType.MESSAGE_SUCCESSFUL_PAYMENT,
            {
              currency: successfulPayment.currency,
              total_amount: successfulPayment.total_amount,
              invoice_payload: successfulPayment.invoice_payload,
              telegram_payment_charge_id: successfulPayment.telegram_payment_charge_id,
              provider_payment_charge_id: successfulPayment.provider_payment_charge_id,
              shipping_option_id: successfulPayment.shipping_option_id,
              order_info: successfulPayment.order_info,
            },
            messageId,
          );
          this.logger.info(`Added payment event to message ${messageId}`);
        }
      }

      if (messageId) {
        this.idempotencyService.markProcessed(messageId.toString());
      }

      return true;
    } catch (error) {
      this.logger.error('Error handling queued message {*}', { error });
      return false;
    }
  }

  verifyWebhookSecret(secretToken: string, expectedSecret: string): boolean {
    if (!secretToken || !expectedSecret) {
      return false;
    }

    try {
      const tokenBuffer = Buffer.from(secretToken);
      const expectedBuffer = Buffer.from(expectedSecret);

      if (tokenBuffer.length !== expectedBuffer.length) {
        return false;
      }

      return crypto.timingSafeEqual(tokenBuffer, expectedBuffer);
    } catch (error) {
      this.logger.error('Webhook secret verification error {*}', { error });
      return false;
    }
  }

  async processWebhookEvent(
    update: TelegramUpdate,
    botToken: string,
    webhookSecret?: string,
  ): Promise<boolean> {
    this.logger.debug('processWebhookEvent START');
    this.logger.debug(`Update ID: ${update.update_id}`);
    this.logger.debug(`Bot token present: ${!!botToken}`);
    
    try {
      const inbox = await this.channelLifecycleService.getInboxByBotToken(botToken);
      if (!inbox) {
        this.logger.debug(`No inbox found for bot token`);
        this.logger.warn(`No inbox found for bot token`);
        return false;
      }
      this.logger.debug(`Inbox found: ${inbox._id}`);

      if (inbox.webhookSecret && webhookSecret) {
        if (!this.verifyWebhookSecret(webhookSecret, inbox.webhookSecret)) {
          this.logger.debug('Webhook secret verification FAILED');
          this.logger.warn(`Webhook secret verification failed for inbox ${inbox._id}`);
          return false;
        }
        this.logger.debug('Webhook secret verified');
      }

      const tenantId = inbox.tenantId;
      await this.channelLifecycleService.updateLastWebhookReceived(inbox._id!.toString(), tenantId);
      this.logger.debug('Updated last webhook received');
      this.logger.debug(`Tenant ID: ${tenantId}`);

      let eventType: QueuedEventType;
      let priority: EventPriority;
      let chatId: string;
      let payload: Record<string, unknown>;

      this.logger.debug('Determining event type from update...');
      
      if (update.message) {
        eventType = QueuedEventType.MESSAGE;
        priority = EventPriority.HIGH;
        chatId = update.message.chat.id.toString();
        payload = { message: update.message, updateId: update.update_id };
      } else if (update.edited_message) {
        eventType = QueuedEventType.EDITED_MESSAGE;
        priority = EventPriority.NORMAL;
        chatId = update.edited_message.chat.id.toString();
        payload = { message: update.edited_message };
      } else if (update.business_message) {
        eventType = QueuedEventType.BUSINESS_MESSAGE;
        priority = EventPriority.HIGH;
        chatId = update.business_message.chat.id.toString();
        payload = { message: update.business_message, updateId: update.update_id };
      } else if (update.channel_post) {
        eventType = QueuedEventType.CHANNEL_POST;
        priority = EventPriority.NORMAL;
        chatId = update.channel_post.chat.id.toString();
        payload = { message: update.channel_post };
      } else if (update.edited_business_message) {
        eventType = QueuedEventType.EDITED_BUSINESS_MESSAGE;
        priority = EventPriority.NORMAL;
        chatId = update.edited_business_message.chat.id.toString();
        payload = { message: update.edited_business_message };
      } else if (update.edited_channel_post) {
        eventType = QueuedEventType.EDITED_CHANNEL_POST;
        priority = EventPriority.NORMAL;
        chatId = update.edited_channel_post.chat.id.toString();
        payload = { message: update.edited_channel_post };
      } else if (update.message_reaction) {
        eventType = QueuedEventType.MESSAGE_REACTION;
        priority = EventPriority.LOW;
        chatId = update.message_reaction.chat.id.toString();
        payload = { reaction: update.message_reaction };
      } else if (update.message_reaction_count) {
        eventType = QueuedEventType.MESSAGE_REACTION_COUNT;
        priority = EventPriority.LOW;
        chatId = update.message_reaction_count.chat.id.toString();
        payload = { reaction_count: update.message_reaction_count };
      } else if (update.inline_query) {
        eventType = QueuedEventType.INLINE_QUERY;
        priority = EventPriority.LOW;
        chatId = update.inline_query.from.id.toString();
        payload = { inline_query: update.inline_query };
      } else if (update.chosen_inline_result) {
        eventType = QueuedEventType.CHOSEN_INLINE_RESULT;
        priority = EventPriority.LOW;
        chatId = update.chosen_inline_result.from.id.toString();
        payload = { chosen_inline_result: update.chosen_inline_result };
      } else if (update.purchased_paid_media) {
        eventType = QueuedEventType.PURCHASED_PAID_MEDIA;
        priority = EventPriority.HIGH;
        chatId = update.purchased_paid_media.from.id.toString();
        payload = { purchased_paid_media: update.purchased_paid_media };
      } else if (update.poll) {
        eventType = QueuedEventType.POLL;
        priority = EventPriority.LOW;
        chatId = 'unknown';
        payload = { poll: update.poll };
      } else if (update.poll_answer) {
        eventType = QueuedEventType.POLL_ANSWER;
        priority = EventPriority.LOW;
        chatId = update.poll_answer.user.id.toString();
        payload = { poll_answer: update.poll_answer };
      } else if (update.my_chat_member) {
        eventType = QueuedEventType.MY_CHAT_MEMBER;
        priority = EventPriority.HIGH;
        chatId = update.my_chat_member.chat.id.toString();
        payload = { chat_member: update.my_chat_member };
      } else if (update.chat_member) {
        eventType = QueuedEventType.CHAT_MEMBER;
        priority = EventPriority.HIGH;
        chatId = update.chat_member.chat.id.toString();
        payload = { chat_member: update.chat_member };
      } else if (update.chat_join_request) {
        eventType = QueuedEventType.CHAT_JOIN_REQUEST;
        priority = EventPriority.HIGH;
        chatId = update.chat_join_request.chat.id.toString();
        payload = { chat_join_request: update.chat_join_request };
      } else if (update.chat_boost) {
        eventType = QueuedEventType.CHAT_BOOST;
        priority = EventPriority.LOW;
        chatId = update.chat_boost.chat.id.toString();
        payload = { chat_boost: update.chat_boost };
      } else if (update.removed_chat_boost) {
        eventType = QueuedEventType.REMOVED_CHAT_BOOST;
        priority = EventPriority.LOW;
        chatId = update.removed_chat_boost.chat.id.toString();
        payload = { removed_chat_boost: update.removed_chat_boost };
      } else if (update.deleted_business_messages) {
        eventType = QueuedEventType.DELETED_BUSINESS_MESSAGES;
        priority = EventPriority.LOW;
        chatId = update.deleted_business_messages.chat.id.toString();
        payload = { deleted_business_messages: update.deleted_business_messages };
      } else if (update.shipping_query) {
        eventType = QueuedEventType.SHIPPING_QUERY;
        priority = EventPriority.HIGH;
        chatId = update.shipping_query.from.id.toString();
        payload = { shipping_query: update.shipping_query };
      } else if (update.pre_checkout_query) {
        eventType = QueuedEventType.PRE_CHECKOUT_QUERY;
        priority = EventPriority.HIGH;
        chatId = update.pre_checkout_query.from.id.toString();
        payload = { pre_checkout_query: update.pre_checkout_query };
      } else {
        this.logger.warn(`Unknown event type for update_id=${update.update_id}`);
        this.logger.warn(`Unknown event type for update_id=${update.update_id}`);
        return false;
      }

      this.logger.debug(`Event type determined: ${eventType}, chatId: ${chatId}`);

      if (update.message?.message_id && this.idempotencyService.isProcessed(update.message.message_id.toString())) {
        this.logger.debug(`Skipping duplicate message: ${update.message.message_id}`);
        this.logger.debug(`Skipping duplicate event: ${update.message.message_id}`);
        return true;
      }

      this.logger.debug(`Checking rate limit for chat: ${chatId}`);
      const rateLimitResult = this.rateLimiterService.checkResourceLimit('telegram', chatId, tenantId);
      if (!rateLimitResult.allowed) {
        this.logger.warn(`Rate limit exceeded: ${rateLimitResult.reason}`);
        this.logger.warn(`Rate limit exceeded for chat ${chatId}: ${rateLimitResult.reason}`);
        return false;
      }

      this.logger.debug(`Checking concurrent limit for chat: ${chatId}`);
      const concurrentSlot = this.rateLimiterService.acquireConcurrentSlot('telegram', chatId);
      if (!concurrentSlot.allowed) {
        this.logger.warn('Concurrent limit exceeded');
        this.logger.warn(`Concurrent request limit exceeded for chat ${chatId}`);
        return false;
      }
      this.logger.debug('Concurrent slot acquired');

      setImmediate(() => concurrentSlot.release());

      this.logger.debug('About to enqueue event...');
      this.eventQueueService.enqueue(
        NativeInboxChannelType.TELEGRAM,
        eventType,
        { channel: NativeInboxChannelType.TELEGRAM, identifier: chatId },
        payload,
        priority,
        tenantId,
      );

      this.logger.debug('Event enqueued successfully');
      this.logger.debug(`Queued ${eventType} event from chat ${chatId} with priority ${priority}`);
      return true;
    } catch (error) {
      this.logger.error('Error processing webhook event {*}', { error });
      this.logger.error('Error processing webhook event {*}', { error });
      return false;
    }
  }

  getMetrics(): TelegramWebhookProcessorMetrics {
    return {
      queue: this.eventQueueService.getMetrics(),
      idempotency: this.idempotencyService.getMetrics(),
      rateLimiter: this.rateLimiterService.getStats(),
    };
  }

  getHealthStatus(): TelegramWebhookProcessorHealthStatus {
    const queueStatus = this.eventQueueService.getQueueStatus();
    return { queue: queueStatus, healthy: queueStatus.healthy };
  }
}
