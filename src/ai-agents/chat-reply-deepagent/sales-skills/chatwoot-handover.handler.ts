import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { HandoverRequestDoc } from '../../../collections/omnichannel.collections.js';
import { ChatwootMessageService } from '../../../services/omnichannel/chatwoot/chatwoot-message.service.js';
import { ChatwootPrivateNoteCategory } from "../../../schemas/enums.schema.js";
import { ManagementAssistantStorage } from '../../../storage/assistants/management-assistant-storage.js';
import { ManagementBusinessAssistantSchema } from '../../../schemas/assistants/management-assistants.schema.js';
import { ObjectId } from 'mongodb';
import { ChatwootInboxBridgeService } from '../../../services/omnichannel/chatwoot/chatwoot-inbox-bridge.service.js';
import { ISkilledAgentRunContext } from './sales-skill-channel-contexts.interfaces.js';
import { ExternalChatwootInboxBridge } from '../../../schemas/omnichannel/chatwoot.schema.js';
import { ChatwootConversationIdSchema } from '../../../schemas/common.schema.js';

@injectable()
export class ChatwootHandoverHandler {
    private readonly logger = getLogger(ChatwootHandoverHandler.name);

    constructor(
        private readonly chatwootMessageService: ChatwootMessageService,
        private readonly managementAssistantStorage: ManagementAssistantStorage,
        private readonly chatwootInboxBridgeService: ChatwootInboxBridgeService
    ) { }

    public async execute(input: HandoverRequestDoc, context: ISkilledAgentRunContext, bridge: ExternalChatwootInboxBridge): Promise<{ success: boolean; message?: string; reason?: string; error?: string }> {
        this.logger.debug('Executing handover', { input });

        try {
            // Change conversation status to open
            await this.chatwootMessageService.openConversation(
                bridge,
                ChatwootConversationIdSchema.parse(context.unifiedConversationId)
            );

            const notificationMessage = `🚨 Handover Alert: ${context.businessEntity.name}\n` +
                `Customer: ${context.customerName || 'Unknown'}\n` +
                `Reason: ${input.reason}${input.otherReason ? ` - ${input.otherReason}` : ''}\n` +
                `${input.urgencyLevel ? `Urgency: ${input.urgencyLevel}\n` : ''}` +
                `${input.requiredSkills?.length ? `Required Skills: ${input.requiredSkills.join(', ')}\n` : ''}` +
                `${input.shortSummaryForHumanAgent}`;

            // Save notification message as private note to conversation for reference
            await this.chatwootMessageService.sendPrivateNote(
                bridge,
                ChatwootConversationIdSchema.parse(context.unifiedConversationId),
                `Handover:\n${notificationMessage}`,
                ChatwootPrivateNoteCategory.HANDOVER
            );

            // Send notification to handover event receivers if management assistant is configured
            try {
                const managementAssistantDoc = await this.managementAssistantStorage.findManagementAssistantByBusinessEntityId(
                    new ObjectId(context.businessEntity._id!.toString()),
                    context.tenantId
                );
                const managementAssistant = managementAssistantDoc ? ManagementBusinessAssistantSchema.parse(managementAssistantDoc) : null;

                if (managementAssistant?.managementConfigSnapshot?.notifyHandoverEvents &&
                    managementAssistant.managementConfigSnapshot.handoverEventReceivers?.length) {

                    // Send notification to each handover event receiver
                    for (const hanoverNotificationReceiver of managementAssistant.managementConfigSnapshot.handoverEventReceivers) {
                        try {
                            // Find the chatwoot inbox bridge
                            const managementHandoverInboxBridge = await this.chatwootInboxBridgeService.findOneChatwootInboxBridge(hanoverNotificationReceiver.inboxBridgeId, context.tenantId);
                            if (!managementHandoverInboxBridge || !managementHandoverInboxBridge.isActive) {
                                this.logger.warn(`Inbox bridge ${hanoverNotificationReceiver.inboxBridgeId} not found or inactive for tenant ${context.tenantId}`);
                                continue;
                            }

                            // Send handover notification message
                            await this.chatwootMessageService.sendMessage(managementHandoverInboxBridge, hanoverNotificationReceiver.chatwootConversationId, notificationMessage);
                            this.logger.info(`Sent handover notification to conversation ${hanoverNotificationReceiver.chatwootConversationId} via bridge ${hanoverNotificationReceiver.inboxBridgeId}`);

                        } catch (receiverError) {
                            this.logger.error(`Failed to send handover notification to receiver ${hanoverNotificationReceiver.inboxBridgeId}:${hanoverNotificationReceiver.chatwootConversationId}: ${receiverError instanceof Error ? receiverError.message : String(receiverError)}`);
                            // Continue with other receivers
                        }
                    }
                }
            } catch (notificationError) {
                this.logger.warn('Failed to send handover notifications', { error: notificationError instanceof Error ? notificationError.message : String(notificationError) });
                // Don't fail the handover if notifications fail
            }

            this.logger.debug('Completed handover successfully');
            return {
                success: true,
                message: 'Handover request initiated successfully',
                reason: input.reason
            };
        } catch (error) {
            this.logger.error('Failed handover', { error: error instanceof Error ? error.message : String(error) });
            return {
                success: false,
                error: error instanceof Error ? error.message : String(error)
            };
        }
    }
}
