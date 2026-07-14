import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { tool } from 'langchain';
import { z } from 'zod';
import { BaseSkillAbstract } from './base-skill.abstract.js';
import { StructuredTool } from '@langchain/core/tools';
import { HandoverRequestDoc } from '../../../collections/omnichannel.collections.js';
import { HandoverReason } from "../../../schemas/enums.schema.js";
import { HandoverUrgency } from "../../../schemas/enums.schema.js";
import { SalesSkillTools } from './sales-skills-tools.constants.js';
import { ChatwootHandoverHandler } from './chatwoot-handover.handler.js';
import { NativeInboxHandoverHandler } from './native-inbox-handover.handler.js';
import { ISkilledAgentRunContext, IChatwootChannelContext } from './sales-skill-channel-contexts.interfaces.js';
import { ExternalChatwootInboxBridge } from '../../../schemas/omnichannel/chatwoot.schema.js';
import { LivekitTool } from './simplified-order-input-tools.handler.js';
import { VoiceInboxChannelType } from '../../../schemas/enums.schema.js';
import { InboxBridgeType } from '../../../schemas/enums.schema.js';
import { NativeInboxChannelType } from '../../../schemas/enums.schema.js';

@injectable()
export class HandoverSkill extends BaseSkillAbstract {
    protected readonly logger = getLogger(HandoverSkill.name);
    readonly name = 'handover';

    constructor(
        private readonly chatwootHandoverHandler: ChatwootHandoverHandler,
        private readonly nativeInboxHandoverHandler: NativeInboxHandoverHandler
    ) {
        super();
    }

    public async isActive(context: ISkilledAgentRunContext): Promise<boolean> {
        // Always active to allow AI to escalate when needed
        return context.channelContext?.channelType !== VoiceInboxChannelType.LIVEKIT;
    }

    public async getInstructions(context: ISkilledAgentRunContext): Promise<string> {
        return `
### Handover to Human Agent
- Use "${SalesSkillTools.HANDOVER_REQUEST}" when you cannot adequately address a customer's request
- Escalate for complex requests, technical issues, frustrated customers, out-of-scope topics, sensitive matters, or when explicitly requested
- Provide clear reason for handover and relevant context
- Continue to be helpful and professional when escalating`.trim();
    }

    public async getLangchainTools(context: ISkilledAgentRunContext): Promise<StructuredTool[]> {
        return [
            this.createHandoverTool(context)
        ];
    }

    public async getLivekitTools(context: ISkilledAgentRunContext): Promise<LivekitTool[]> {
        return [];
    }

    private createHandoverTool(context: ISkilledAgentRunContext) {
        const channelType = context.channelContext?.channelType;
        
        // Get Chatwoot bridge if this is a Chatwoot channel
        const chatwootContext = context.channelContext as IChatwootChannelContext | undefined;
        const bridge = chatwootContext?.chatwootInboxBridge as ExternalChatwootInboxBridge | undefined;
        
        return tool(
            async (input: HandoverRequestDoc) => {
                // Route to appropriate handler based on channel type
                if (channelType === InboxBridgeType.CHATWOOT) {
                    if (!bridge) {
                        return { success: false, error: 'Chatwoot inbox bridge not found' };
                    }
                    return this.chatwootHandoverHandler.execute(input, context, bridge);
                } else if (this.isNativeInboxChannel(channelType)) {
                    // Handle native inboxes (Facebook, Telegram, etc.)
                    return this.nativeInboxHandoverHandler.execute(input, context);
                } else {
                    return { 
                        success: false, 
                        error: `Handover not supported for channel type: ${channelType}` 
                    };
                }
            },
            {
                name: SalesSkillTools.HANDOVER_REQUEST,
                description: "Request handover to a human agent when you cannot adequately address the customer's request. Provide detailed reasoning including context, actions attempted, urgency level, and required skills for effective handover.",
                schema: z.object({
                    reason: z.enum([
                        HandoverReason.COMPLEX_REQUEST,
                        HandoverReason.TECHNICAL_ISSUE,
                        HandoverReason.CUSTOMER_FRUSTRATION,
                        HandoverReason.CUSTOMER_REQUESTED,
                        HandoverReason.OUT_OF_SCOPE,
                        HandoverReason.SENSITIVE_TOPIC,
                        HandoverReason.BUSINESS_CRITICAL,
                        HandoverReason.OTHER
                    ] as const),
                    otherReason: z.string().optional(),
                    urgencyLevel: z.enum([
                        HandoverUrgency.LOW,
                        HandoverUrgency.MEDIUM,
                        HandoverUrgency.HIGH,
                        HandoverUrgency.CRITICAL
                    ] as const).optional(),
                    requiredSkills: z.array(z.string()).optional(),
                    shortSummaryForHumanAgent: z.string()
                }),
            }
        );
    }

    private isNativeInboxChannel(channelType: string | undefined): boolean {
        return Object.values(NativeInboxChannelType).includes(channelType as NativeInboxChannelType);
    }
}
