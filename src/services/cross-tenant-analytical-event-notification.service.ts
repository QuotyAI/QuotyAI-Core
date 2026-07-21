import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { getLogger } from '@logtape/logtape';
import { AnalyticsStorage } from '../storage/analytics-storage.js';
import { ConversationStorage } from '../storage/omnichannel/conversation-storage.js';
import { SenderTypeEnum, MessageDirection, MessageStatusEnum, NativeInboxChannelType } from '../schemas/enums.schema.js';
import { UnifiedNativeInboxConversationService } from './omnichannel/unified-native-inbox-conversation.service.js';
import { TelegramSdkService } from './omnichannel/telegram/telegram-sdk.service.js';
import { FacebookSdkService } from './omnichannel/facebook/facebook-sdk.service.js';
import { CrossTenantAnalyticalEventDoc } from '../collections/analytics.collections.js';
import { CrossTenantAnalyticalEventSubscriptionDoc } from '../collections/analytics.collections.js';
import { CrossTenantAnalyticalEventNotificationDoc } from '../collections/analytics.collections.js';
import { CrossTenantAnalyticalEventType } from '../schemas/enums.schema.js';

@injectable()
export class CrossTenantAnalyticalEventNotificationService {
  private readonly logger = getLogger(CrossTenantAnalyticalEventNotificationService.name);

  constructor(
    private readonly analyticsStorage: AnalyticsStorage,
    private readonly conversationStorage: ConversationStorage,
    private readonly unifiedConversationService: UnifiedNativeInboxConversationService,
    private readonly telegramSdkService: TelegramSdkService,
    private readonly facebookSdkService: FacebookSdkService
  ) {}

  async processEvent(event: CrossTenantAnalyticalEventDoc): Promise<void> {
    this.logger.debug('Processing analytical event for notifications {*}', {
      eventId: event._id.toString(),
      type: event.type,
      event: { ...event }
    });

    try {
      const matchingSubscriptions = await this.findMatchingSubscriptions(event);

      this.logger.debug(`Found ${matchingSubscriptions.length} matching subscriptions for event {*}`, {
        eventId: event._id.toString(),
        count: matchingSubscriptions.length
      });

      for (const subscription of matchingSubscriptions) {
        await this.createNotification(subscription, event);
      }

    } catch (error) {
      this.logger.error('Failed to process event notifications {*}', {
        eventId: event._id.toString(),
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  private async findMatchingSubscriptions(event: CrossTenantAnalyticalEventDoc): Promise<CrossTenantAnalyticalEventSubscriptionDoc[]> {
    const subscriptions = await this.analyticsStorage.findSubscriptionsByTenant(event.tenantId);

    return subscriptions.filter(subscription => this.doesSubscriptionMatchEvent(subscription, event));
  }

  private doesSubscriptionMatchEvent(subscription: CrossTenantAnalyticalEventSubscriptionDoc, event: CrossTenantAnalyticalEventDoc): boolean {
    if (!subscription.eventTypes || subscription.eventTypes.length === 0) {
      return true;
    }

    return subscription.eventTypes.includes(event.type);
  }

  private async createNotification(subscription: CrossTenantAnalyticalEventSubscriptionDoc, event: CrossTenantAnalyticalEventDoc): Promise<CrossTenantAnalyticalEventNotificationDoc> {
    const notification: CrossTenantAnalyticalEventNotificationDoc = {
      _id: new ObjectId(),
      eventId: event._id,
      subscriptionId: subscription._id,
      deliveryStatus: 'pending',
      createdAt: new Date(),
    };

    await this.analyticsStorage.createNotification(notification);

    await this.deliverToNativeInbox(subscription, event, notification);

    return notification;
  }

  private formatEventMessage(event: CrossTenantAnalyticalEventDoc): string {
    switch (event.type) {
      case CrossTenantAnalyticalEventType.USER_SIGNED_UP:
        const userSignedUp = event;
        return `New user signed up: ${userSignedUp.payload.email} (ID: ${userSignedUp.payload.userId})`;
      case CrossTenantAnalyticalEventType.BUSINESS_ENTITY_CREATED:
        const businessCreated = event;
        return `Business entity created: ${businessCreated.payload.name} (ID: ${businessCreated.payload.businessEntityId})`;
      case CrossTenantAnalyticalEventType.INBOX_CONNECTED:
        const inboxConnected = event;
        return `Inbox connected: Channel ${inboxConnected.payload.channel} (ID: ${inboxConnected.payload.inboxId})`;
      case CrossTenantAnalyticalEventType.ASSISTANT_DEPLOYED:
        const assistantDeployed = event;
        return `Assistant deployed: ${assistantDeployed.payload.name} (ID: ${assistantDeployed.payload.businessEntityId})`;
      case CrossTenantAnalyticalEventType.INTEGRATION_ADDED:
        const integrationAdded = event;
        let message = `Integration added: Type ${integrationAdded.payload.integrationType}`;
        if (integrationAdded.payload.businessEntityId) {
          message += ` for entity ${integrationAdded.payload.businessEntityId}`;
        }
        return message;
      case CrossTenantAnalyticalEventType.API_KEY_CREATED:
        const apiKeyCreated = event;
        return `API key created: ${apiKeyCreated.payload.name} (ID: ${apiKeyCreated.payload.apiKeyId})`;
      case CrossTenantAnalyticalEventType.USER_INVITED:
        const userInvited = event;
        let inviteMessage = `User invited: ${userInvited.payload.email} (ID: ${userInvited.payload.invitedUserId})`;
        if (userInvited.payload.invitedByUserId) {
          inviteMessage += ` by user ${userInvited.payload.invitedByUserId}`;
        }
        return inviteMessage;
      case CrossTenantAnalyticalEventType.TENANT_UPDATED:
        const tenantUpdated = event;
        return `Tenant updated. Fields modified: ${tenantUpdated.payload.updatedFields.join(', ')}`;
      default:
        return `Event occurred: ${event}`;
    }
  }

  private async deliverToNativeInbox(
    subscription: CrossTenantAnalyticalEventSubscriptionDoc,
    event: CrossTenantAnalyticalEventDoc,
    notification: CrossTenantAnalyticalEventNotificationDoc
  ): Promise<void> {
    try {
      const inbox = await this.conversationStorage.getInboxById(subscription.targetInboxId);

      if (!inbox) {
        this.logger.warn('Target inbox not found {*}', {
          targetInboxId: subscription.targetInboxId.toString()
        });
        return;
      }

      const conversation = await this.conversationStorage.getConversationById(
        subscription.targetConversationId,
        inbox.tenantId
      );

      if (!conversation) {
        this.logger.warn('Target conversation not found {*}', {
          targetConversationId: subscription.targetConversationId,
          inboxTenantId: inbox.tenantId
        });
        return;
      }
      const conversationId = subscription.targetConversationId.toString();

      const sender: { id: string; type: SenderTypeEnum } = {
        id: 'system',
        type: SenderTypeEnum.SYSTEM
      };

      const messageText = this.formatEventMessage(event);

      if (inbox.channel === NativeInboxChannelType.TELEGRAM) {
        const conversation = await this.conversationStorage.getConversationById(
          new ObjectId(conversationId),
          inbox.tenantId
        );

        if (conversation) {
          const contact = await this.conversationStorage.getContactById(conversation.contactId, inbox.tenantId);

          if (contact) {
            const chatId = contact.channelIdentifiers.find(
              (c) => c.channel === NativeInboxChannelType.TELEGRAM,
            )?.identifier;

            if (chatId && inbox.credentials?.botToken) {
              await this.telegramSdkService.sendMessage(
                inbox.credentials.botToken,
                chatId,
                messageText || ''
              );
            }
          }
        }

        await this.unifiedConversationService.storeMessage(
          inbox.channel,
          {
            text: messageText,
            attachments: [],
            externalId: `notification_${event._id.toString()}_${subscription._id.toString()}`,
          },
          conversationId,
          sender,
          inbox.tenantId,
          inbox._id.toString(),
          MessageDirection.OUTBOUND,
          MessageStatusEnum.SENT
        );
      } else if (inbox.channel === NativeInboxChannelType.FACEBOOK) {
        const conversation = await this.conversationStorage.getConversationById(
          new ObjectId(conversationId),
          inbox.tenantId
        );

        if (conversation) {
          const contact = await this.conversationStorage.getContactById(conversation.contactId, inbox.tenantId);

          if (contact) {
            const psid = contact.channelIdentifiers.find(
              c => c.channel === NativeInboxChannelType.FACEBOOK
            )?.identifier;

            if (psid && inbox.credentials?.pageId && inbox.credentials?.accessToken) {
              await this.facebookSdkService.sendMessage(
                inbox.credentials.pageId,
                inbox.credentials.accessToken,
                psid,
                messageText || ''
              );
            }
          }
        }

        await this.unifiedConversationService.storeMessage(
          inbox.channel,
          {
            text: messageText,
            attachments: [],
            externalId: `notification_${event._id.toString()}_${subscription._id.toString()}`,
          },
          conversationId,
          sender,
          inbox.tenantId,
          inbox._id.toString(),
          MessageDirection.OUTBOUND,
          MessageStatusEnum.SENT
        );
      } else {
        await this.unifiedConversationService.storeMessage(
          inbox.channel,
          {
            text: messageText,
            attachments: [],
            externalId: `notification_${event._id.toString()}_${subscription._id.toString()}`,
          },
          conversationId,
          sender,
          inbox.tenantId,
          inbox._id.toString(),
          MessageDirection.OUTBOUND,
          MessageStatusEnum.SENT
        );
      }

      await this.analyticsStorage.updateNotificationStatus(notification._id, 'delivered');
    } catch (error) {
      this.logger.error('Failed to deliver notification {*}', {
        eventId: event._id.toString(),
        notificationId: notification._id.toString(),
        error: error instanceof Error ? error.message : String(error)
      });

      await this.analyticsStorage.updateNotificationStatus(notification._id, 'failed');
    }
  }
}
