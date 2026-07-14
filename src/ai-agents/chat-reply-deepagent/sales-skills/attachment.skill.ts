import { getLogger } from '@logtape/logtape';
import { tool } from 'langchain';
import { z } from 'zod';
import { BaseSkillAbstract } from './base-skill.abstract.js';
import { StructuredTool } from '@langchain/core/tools';
import { SalesSkillTools } from './sales-skills-tools.constants.js';
import { IAttachmentSkillContext, ISkilledAgentRunContext } from './sales-skill-channel-contexts.interfaces.js';
import { LivekitTool } from './simplified-order-input-tools.handler.js';
import { VoiceInboxChannelType } from '../../../schemas/enums.schema.js';
import { BusinessEntityAttachmentFileDoc } from '../../../collections/businesses.collections.js';

interface AttachmentOption {
  id: string;
  name: string;
  description?: string;
}

export class AttachmentSkill extends BaseSkillAbstract {
    protected readonly logger = getLogger(AttachmentSkill.name);
    readonly name = 'attachment';

    constructor() {
        super();
    }

    public async isActive(context: IAttachmentSkillContext): Promise<boolean> {
        try {
            const isChat = context.channelContext?.channelType !== VoiceInboxChannelType.LIVEKIT;
            const availableAttachments = this.getAvailableAttachments(context);
            return isChat && availableAttachments.length > 0;
        } catch (error) {
            this.logger.error('Error checking attachment availability', { error: error instanceof Error ? error.message : String(error) });
            return false;
        }
    }

    public async getInstructions(_context: IAttachmentSkillContext): Promise<string> {
        return `
### Attachments
- Use "${SalesSkillTools.SEND_ATTACHMENTS}" to send relevant attachments to customers during conversations.
- Only send attachments when they are highly relevant to the customer's current needs or questions.
- Consider the conversation stage and customer query when deciding which attachments to send.
- Always provide context about why you're sending the attachments and what the customer should do with it.`.trim();
    }

    public async getLangchainTools(context: IAttachmentSkillContext): Promise<StructuredTool[]> {
        return [
            this.createSendAttachmentsTool(context)
        ];
    }

    public async getLivekitTools(_context: ISkilledAgentRunContext): Promise<LivekitTool[]> {
        return [];
    }

    private createSendAttachmentsTool(context: IAttachmentSkillContext): StructuredTool {
        const availableAttachments = this.getAvailableAttachments(context);
        const availableIds = availableAttachments.map(a => a.id);

        let toolDescription = "Send relevant attachments to the customer during the conversation. Only use when the attachments are highly relevant to the customer's current needs.";
        if (availableAttachments.length > 0) {
            toolDescription += `\n\nAvailable attachments:`;
            for (const attachment of availableAttachments) {
                toolDescription += `\n- ID: ${attachment.id}`;
                toolDescription += `\n  Name: ${attachment.name}`;
                if (attachment.description) {
                    toolDescription += `\n  ${attachment.description}`;
                }
            }
        }

        return tool(
            async ({ attachmentIds, reason }) => {
                this.logger.debug('Invoking sendAttachments tool', { attachmentIds, reason });

                const invalidIds = attachmentIds.filter((id: string) => !availableIds.includes(id));
                if (invalidIds.length > 0) {
                    const errorMsg = `Attachment IDs not available or already sent: ${invalidIds.join(', ')}. Available IDs: ${availableIds.join(', ')}`;
                    this.logger.error('Invalid attachment IDs provided', { invalidIds, availableIds });
                    return { error: errorMsg };
                }

                context.attachmentsInstructionsIdsToSend.push(...attachmentIds);

                return { success: true };
            },
            {
                name: SalesSkillTools.SEND_ATTACHMENTS,
                description: toolDescription,
                schema: z.object({
                    attachmentIds: z.array(z.string()).min(1).describe(`Attachment file IDs to send. Must be from: ${availableIds.join(', ')}`),
                    reason: z.string().describe("Brief explanation of why these attachments are being sent and what the customer should do with them")
                }),
            }
        );
    }

    private getAvailableAttachments(context: IAttachmentSkillContext): AttachmentOption[] {
        const sentIds = context.conversationState?.sentAttachmentsInstructionsIds || [];
        const files = context.businessAttachmentFiles || [];

        return files
            .filter(file => !sentIds.includes(file._id.toString()))
            .map(file => this.mapToAttachmentOption(file));
    }

    private mapToAttachmentOption(file: BusinessEntityAttachmentFileDoc): AttachmentOption {
        return {
            id: file._id.toString(),
            name: file.generatedName || file.originalName || 'Unknown file',
            description: file.generatedDescription,
        };
    }
}
