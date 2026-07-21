import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { HandoverRequestDoc } from '../../../collections/omnichannel.collections.js';
import { ISkilledAgentRunContext } from './sales-skill-channel-contexts.interfaces.js';
import { InternalMessageType, SenderTypeEnum, AssistantRole } from '../../../schemas/enums.schema.js';
import { MessageSender, NativeInboxConversationIdSchema } from '../../../schemas/omnichannel/native-inbox-common.schema.js';
import { HandoverDataDoc } from '../../../collections/omnichannel.collections.js';
import { UnifiedNativeInboxConversationService } from '../../../services/omnichannel/unified-native-inbox-conversation.service.js';
import { ConversationStorage } from '../../../storage/omnichannel/conversation-storage.js';


@injectable()
export class NativeInboxHandoverHandler {
    private readonly logger = getLogger(NativeInboxHandoverHandler.name);

    constructor(
        private readonly unifiedNativeInboxConversationService: UnifiedNativeInboxConversationService,
        private readonly conversationStorage: ConversationStorage
    ) { }

    public async execute(
        input: HandoverRequestDoc,
        context: ISkilledAgentRunContext
    ): Promise<{ success: boolean; message?: string; reason?: string; error?: string }> {
        this.logger.debug('Executing native inbox handover', { input, conversationId: context.unifiedConversationId, businessEntityId: context.businessEntity._id });

        try {
            const conversationId = NativeInboxConversationIdSchema.parse(context.unifiedConversationId);
            const tenantId = context.tenantId;
            const businessEntityId = context.businessEntity._id;
            const assistantRole = AssistantRole.SALES;

            // Fetch the conversation to get inboxId and channel
            const conversation = await this.conversationStorage.getConversationById(
                conversationId,
                tenantId
            );

            if (!conversation) {
                return {
                    success: false,
                    error: `Conversation ${conversationId} not found`
                };
            }

            // Build handover state
            const handoverData: HandoverDataDoc = {
                handedOverAt: new Date(),
                handedOverBy: 'AI_AGENT',
                reason: `${input.reason}${input.otherReason ? ` - ${input.otherReason}` : ''}`,
            };

            // Update conversation handover state for the specific AI assistant
            await this.unifiedNativeInboxConversationService.updateNativeInboxConversationHandover(
                tenantId,
                conversationId,
                businessEntityId,
                assistantRole,
                handoverData
            );

            // Create a system message indicating handover
            const handoverMessageText = `🚨 Handover to Human Agent\n\n` +
                `Reason: ${input.reason}${input.otherReason ? ` - ${input.otherReason}` : ''}\n` +
                `${input.urgencyLevel ? `Urgency: ${input.urgencyLevel}\n` : ''}` +
                `${input.requiredSkills?.length ? `Required Skills: ${input.requiredSkills.join(', ')}\n` : ''}\n` +
                `Summary: ${input.shortSummaryForHumanAgent}`;

            // Store handover message in the conversation
            const sender: MessageSender = { id: '', type: SenderTypeEnum.SYSTEM };
            await this.unifiedNativeInboxConversationService.storeInternalMessage(
                conversation.channel,
                conversationId,
                tenantId,
                conversation.inboxId,
                sender,
                handoverMessageText,
                InternalMessageType.HANDOVER,
                {
                    businessEntityId,
                    assistantRole,
                    handedOverBy: handoverData.handedOverBy,
                    reason: handoverData.reason,
                    timestamp: new Date().toISOString(),
                    type: 'handover',
                }
            );

            this.logger.info(`Handover completed for conversation ${conversationId}`);

            return {
                success: true,
                message: 'Handover request initiated successfully. A human agent will take over this conversation.',
                reason: input.reason
            };
        } catch (error) {
            this.logger.error('Failed to execute native inbox handover', {
                error: error instanceof Error ? error.message : String(error),
                conversationId: context.unifiedConversationId
            });
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to execute handover'
            };
        }
    }
}
