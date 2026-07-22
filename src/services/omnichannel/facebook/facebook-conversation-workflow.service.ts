import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { ConversationStorage } from '../../../storage/omnichannel/conversation-storage.js';
import { FacebookChannelLifecycleService } from './facebook-channel-lifecycle.service.js';
import { FacebookSdkService } from './facebook-sdk.service.js';
import { UnifiedChatbotService } from '../../assistants/unified-sales-assistant-chatbot.service.js';
import { FacebookChannelInput } from '../../assistants/inbox-adapters/channel-inputs.js';
import { eventBus } from '../../realtime-event-bus-for-frontend.js';
import { OmnichannelMessageAttachmentsService, RawAttachment, NativeInboxMessageAttachment } from '../shared/omnichannel-message-attachments.service.js';
import { BusinessCodeBaseEnvironmentName } from '../../../schemas/enums.schema.js';
import {
    SendMessageResult,
    FacebookWebhookMessage,
    SendFacebookMessageResultSchema,
} from '../../../schemas/omnichannel/facebook.schema.js';
import { NativeInboxMessageImageAttachmentDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxContactDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxConversationDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxDoc } from '../../../collections/omnichannel.collections.js';
import { NativeInboxContactSource } from '../../../schemas/enums.schema.js';
import { UnifiedNativeInboxConversationService } from '../unified-native-inbox-conversation.service.js';
import { InternalMessageType, MessageDirection, MessageStatusEnum, NativeInboxChannelType, SenderTypeEnum, LLMProcessType } from '../../../schemas/enums.schema.js';
import { ProcessIncomingMessageResult, ContactProfileUpdate, NativeInboxConversationSchema, parseConversationReplyActor } from '../../../schemas/omnichannel/native-inbox-common.schema.js';
import { isAiEnabledForConversation } from '../../../utils/omnichannel.util.js';
import { LlmConfigService } from '../../llm-config.service.js';

@injectable()
export class FacebookConversationWorkflowService {
    private readonly logger = getLogger(FacebookConversationWorkflowService.name);

    constructor(
        private readonly conversationStorage: ConversationStorage,
        private readonly unifiedConversationService: UnifiedNativeInboxConversationService,
        private readonly facebookChannelLifecycleService: FacebookChannelLifecycleService,
        private readonly facebookSdkService: FacebookSdkService,
        private readonly omnichannelMessageAttachmentsService: OmnichannelMessageAttachmentsService,
        private readonly unifiedSalesAssistantChatbotService: UnifiedChatbotService,
        private readonly llmConfigService: LlmConfigService
    ) { }

    async processIncomingMessage(
        pageId: string,
        psid: string,
        message: { mid: string; text?: string; attachments?: { type: string; payload?: { url?: string } }[]; quick_reply?: { payload: string } },
        tenantId: ObjectId,
        timestamp: Date,
    ): Promise<ProcessIncomingMessageResult> {
        this.logger.info(`Processing incoming message from ${psid}: ${message.text || '[attachment]'}`);

        try {
            const inbox = await this.facebookChannelLifecycleService.getInboxByPageId(pageId, tenantId);
            if (!inbox) {
                this.logger.warn(`No inbox found for page ${pageId}`);
                return { success: false };
            }

            const contact = await this.findOrCreateContact(
                psid,
                pageId,
                tenantId,
            );

            const conversation = await this.unifiedConversationService.findOrCreateConversation(
                NativeInboxChannelType.FACEBOOK,
                psid,
                inbox._id.toString(),
                tenantId,
                psid
            );

            const rawAttachments = this.extractRawAttachments(message.attachments);
            const attachments = await this.processAttachmentsWithLlmConfig(
                rawAttachments,
                tenantId,
                conversation._id.toString(),
                inbox._id.toString(),
            );

            const createdMessage = await this.unifiedConversationService.storeMessage(
                NativeInboxChannelType.FACEBOOK,
                {
                    text: message.text,
                    attachments,
                    externalId: message.mid,
                },
                conversation._id.toString(),
                { id: contact._id.toString(), type: SenderTypeEnum.CONTACT },
                tenantId,
                inbox._id.toString(),
                MessageDirection.INBOUND,
                MessageStatusEnum.DELIVERED,
            );

            this.logger.info(`Stored message ${message.mid} for conversation ${conversation._id}`);
            eventBus.emit('message:new', {
                messageId: createdMessage._id instanceof ObjectId ? createdMessage._id : new ObjectId(createdMessage._id as string),
                conversationId: conversation._id,
                inboxId: inbox._id,
                tenantId,
                channel: NativeInboxChannelType.FACEBOOK,
            });

            if (isAiEnabledForConversation(conversation)) {
                await this.triggerAiResponse(conversation, inbox, message, psid, pageId, tenantId, attachments);
            }

            return {
                success: true,
                conversation: NativeInboxConversationSchema.parse({
                    ...conversation,
                    contact: contact,
                    replyActor: parseConversationReplyActor(conversation.aiReplyAssistantAssignment)
                }),
                contact,
                messageId: message.mid,
            };
        } catch (error) {
            this.logger.error('Error processing incoming message {*}', { error });
            return { success: false };
        }
    }

    async processDeliveryEvent(
        pageId: string,
        senderId: string,
        mids: string[],
        tenantId: ObjectId,
        timestamp: Date,
    ): Promise<void> {
        this.logger.debug(`Messages delivered to ${senderId}: ${mids.join(', ') || 'N/A'}`);

        try {
            if (mids.length > 0) {
                for (const mid of mids) {
                    await this.conversationStorage.updateMessageStatusWithEvent(
                        NativeInboxChannelType.FACEBOOK,
                        mid,
                        tenantId,
                        MessageStatusEnum.DELIVERED,
                        'delivery',
                        { deliveredAt: timestamp },
                        timestamp
                    );
                }
                this.logger.debug(`Updated ${mids.length} messages to DELIVERED status with events`);
            }
        } catch (error) {
            this.logger.error('Error handling delivery event {*}', { error });
        }
    }

    async processReadEvent(
        pageId: string,
        senderId: string,
        mids: string[],
        watermark: string,
        timestamp: Date,
        tenantId: ObjectId,
    ): Promise<void> {
        this.logger.debug(`Message read by ${senderId} at ${watermark}: ${mids.length > 0 ? mids.join(', ') : 'bulk read'}`);

        try {
            const inbox = await this.facebookChannelLifecycleService.getInboxByPageId(pageId, tenantId);
            if (!inbox) {
                return;
            }

            const contact = await this.conversationStorage.findContactByChannelIdentifier(tenantId, NativeInboxChannelType.FACEBOOK, senderId);

            if (!contact) {
                return;
            }

            const conversation = await this.unifiedConversationService.findOrCreateConversation(
                NativeInboxChannelType.FACEBOOK,
                senderId,
                inbox._id.toString(),
                tenantId,
                senderId
            );

            if (mids.length > 0) {
                for (const mid of mids) {
                    await this.conversationStorage.updateMessageStatusWithEvent(
                        NativeInboxChannelType.FACEBOOK,
                        mid,
                        tenantId,
                        MessageStatusEnum.READ,
                        'read',
                        { readAt: timestamp },
                        timestamp
                    );
                }
                this.logger.debug(`Updated ${mids.length} specific messages to READ status with events`);
            } else {
                const readTimestamp = new Date(watermark);

                await this.conversationStorage.markConversationAsRead(
                    NativeInboxChannelType.FACEBOOK,
                    conversation._id.toString(),
                    tenantId,
                );
                this.logger.debug(`Updated all messages before watermark to READ status`);
            }

            await this.conversationStorage.updateConversationReadStatus(
                conversation._id.toString(),
                tenantId,
                timestamp,
            );
        } catch (error) {
            this.logger.error('Error handling read event {*}', { error });
        }
    }

    async findInboxForPage(pageId: string, tenantId: ObjectId): Promise<NativeInboxDoc | null> {
        return this.facebookChannelLifecycleService.getInboxByPageId(pageId, tenantId);
    }

    async findOrCreateContact(
        psid: string,
        pageId: string,
        tenantId: ObjectId,
    ): Promise<NativeInboxContactDoc> {
        const existing = await this.conversationStorage.findContactByChannelIdentifier(tenantId, NativeInboxChannelType.FACEBOOK, psid);

        if (existing) {
            await this.conversationStorage.updateContactByChannelIdentifier(tenantId, NativeInboxChannelType.FACEBOOK, psid, {
                lastActivityAt: new Date(),
            });
            return { ...existing, lastActivityAt: new Date() };
        }

        const inbox = await this.facebookChannelLifecycleService.getInboxByPageId(pageId, tenantId);
        let profile: { id: string; name: string; firstName?: string; lastName?: string; profilePic?: string; locale?: string; timezone?: number; gender?: string } | null = null;

        if (inbox?.credentials?.accessToken) {
            profile = await this.facebookSdkService.getUserProfile(
                pageId,
                inbox.credentials.accessToken,
                psid,
            );
        }

        const customAttributes: Record<string, unknown> = {};
        if (profile?.firstName) {
            customAttributes.firstName = profile.firstName;
        }
        if (profile?.lastName) {
            customAttributes.lastName = profile.lastName;
        }
        if (profile?.locale) {
            customAttributes.locale = profile.locale;
        }
        if (profile?.timezone !== undefined) {
            customAttributes.timezone = profile.timezone;
        }
        if (profile?.gender) {
            customAttributes.gender = profile.gender;
        }

        return this.conversationStorage.createContact(tenantId, {
            tenantId: new ObjectId(tenantId),
            name: profile?.name,
            avatarUrl: profile?.profilePic,
            channelIdentifiers: [{
                channel: NativeInboxChannelType.FACEBOOK,
                identifier: psid,
                username: profile?.name,
            }],
            source: NativeInboxContactSource.CHANNEL,
            customAttributes: Object.keys(customAttributes).length > 0 ? customAttributes : undefined,
            lastActivityAt: new Date(),
        });
    }

    async updateContactProfile(
        psid: string,
        tenantId: ObjectId,
        profile: ContactProfileUpdate,
    ): Promise<void> {
        const updateData: Partial<NativeInboxContactDoc> = {
            updatedAt: new Date(),
        };

        if (profile.name !== undefined) {
            updateData.name = profile.name;
        }
        if (profile.avatarUrl !== undefined) {
            updateData.avatarUrl = profile.avatarUrl;
        }
        if (profile.email !== undefined) {
            updateData.email = profile.email;
        }
        if (profile.phone !== undefined) {
            updateData.phone = profile.phone;
        }

        await this.conversationStorage.updateContactByChannelIdentifier(tenantId, NativeInboxChannelType.FACEBOOK, psid, updateData);
    }

    async sendHumanAgentMessage(
        inboxId: string,
        conversationId: string,
        tenantId: ObjectId,
        senderId: string,
        message: {
            text?: string;
            attachmentUrl?: string;
            attachmentType?: 'image' | 'video' | 'file';
            replyToMessageId?: string;
        },
    ): Promise<SendMessageResult> {
        const conversation = await this.conversationStorage.getConversationByIdWithInboxCheck(
            new ObjectId(conversationId),
            tenantId,
            new ObjectId(inboxId),
        );

        if (!conversation) {
            throw new Error('Conversation not found');
        }

        const contact = await this.conversationStorage.getContactById(conversation.contactId, tenantId);

        if (!contact) {
            throw new Error('Contact not found');
        }

        const psid = contact.channelIdentifiers.find(
            c => c.channel === NativeInboxChannelType.FACEBOOK
        )?.identifier;

        if (!psid) {
            throw new Error('Contact has no Facebook PSID');
        }

        const inbox = await this.facebookChannelLifecycleService.getInboxById(inboxId, tenantId);
        if (!inbox?.credentials?.pageId || !inbox?.credentials?.accessToken) {
            throw new Error('Inbox credentials not configured');
        }

        const sendResult = await this.facebookSdkService.sendMessage(
            inbox.credentials.pageId,
            inbox.credentials.accessToken,
            psid,
            message.text || ''
        );

        if (!sendResult.success) {
            return SendFacebookMessageResultSchema.parse({
                success: sendResult.success,
                messageId: sendResult.messageId,
                errorMessage: sendResult.error
            });
        }

        const attachments = message.attachmentUrl
            ? [{
                url: message.attachmentUrl,
                mimeType: message.attachmentType,
            } as NativeInboxMessageImageAttachmentDoc]
            : undefined;

        const rawFacebookMessage = {
            mid: sendResult.messageId || `outgoing_${Date.now()}`,
            text: message.text,
        } as unknown as FacebookWebhookMessage;

        await this.unifiedConversationService.storeMessage(
            NativeInboxChannelType.FACEBOOK,
            {
                text: message.text,
                attachments,
                externalId: sendResult.messageId || `outgoing_${Date.now()}`,
                src: rawFacebookMessage,
            },
            conversationId,
            { id: senderId, type: SenderTypeEnum.HUMAN_AGENT },
            tenantId,
            inboxId,
            MessageDirection.OUTBOUND,
            MessageStatusEnum.SENT,
        );

        return SendFacebookMessageResultSchema.parse({
            success: sendResult.success,
            messageId: sendResult.messageId,
            errorMessage: undefined
        });
    }

    private extractRawAttachments(
        attachments?: { type: string; payload?: { url?: string } }[]
    ): RawAttachment[] {
        if (!attachments || attachments.length === 0) {
            return [];
        }

        return attachments.map(att => ({
            url: att.payload?.url || '',
            type: att.type,
        }));
    }

    private async triggerAiResponse(
        conversation: NativeInboxConversationDoc,
        inbox: NativeInboxDoc,
        message: { mid: string; text?: string; attachments?: { type: string; payload?: { url?: string } }[]; quick_reply?: { payload: string } },
        psid: string,
        pageId: string,
        tenantId: ObjectId,
        attachments: NativeInboxMessageAttachment[],
    ): Promise<void> {
        this.logger.info(`AI enabled for inbox ${inbox._id}, triggering AI response`);

        const abortController = new AbortController();

        const channelInput: FacebookChannelInput = {
            tenantId,
            conversationId: conversation._id,
            message: message.text || '',
            pageId,
            psid: psid,
            senderId: psid,
            inbox,
            inboxId: inbox._id
        };

        try {
            await this.unifiedSalesAssistantChatbotService.processIncomingMessage(
                NativeInboxChannelType.FACEBOOK,
                tenantId,
                new ObjectId(conversation.aiReplyAssistantAssignment!.businessEntityId),
                conversation.aiReplyAssistantAssignment!.environmentName || BusinessCodeBaseEnvironmentName.LIVE,
                channelInput,
                abortController.signal,
            );
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
            await this.unifiedConversationService.storeInternalMessage(
                NativeInboxChannelType.FACEBOOK,
                conversation._id,
                tenantId,
                inbox._id,
                { id: 'system', type: SenderTypeEnum.SYSTEM },
                `AI assistant failed to generate response: ${errorMessage}`,
                InternalMessageType.ALERT,
                { error: errorMessage, timestamp: new Date() }
            );
            throw error;
        }
    }

    private async processAttachmentsWithLlmConfig(
        rawAttachments: RawAttachment[],
        tenantId: ObjectId,
        conversationId?: string,
        inboxId?: string,
    ): Promise<NativeInboxMessageAttachment[]> {
        if (rawAttachments.length > 0) {
            try {
                const llmConfig = await this.llmConfigService.resolve({
                    processType: LLMProcessType.CHAT_AGENT,
                    tenantId,
                    context: {
                        conversationId,
                        inboxId,
                    },
                });
                const abortController = new AbortController();
                return await this.omnichannelMessageAttachmentsService.processAttachments(rawAttachments, tenantId, llmConfig, abortController.signal);
            } catch (error) {
                this.logger.error('Failed to resolve LLM config or process attachments', { error });
                return [];
            }
        }
        return [];
    }
}
