import { injectable } from 'tsyringe';
import { IndustryPromptComponent } from './industry-prompt.component.js';
import { getToneInstructions, getPitchIntensityInstructions, getHandoverSensitivityInstructions } from './tone-prompt.component.js';
import { VoiceInboxChannelType, HandoverSensitivity, LlmMessageRole, Industry } from '../../../schemas/enums.schema.js';
import { PitchIntensity } from '../../../schemas/enums.schema.js';
import { AssistantTone } from '../../../schemas/enums.schema.js';
import { ISkilledAgentRunContext } from '../sales-skills/sales-skill-channel-contexts.interfaces.js';

interface BuildSystemPromptResult {
    systemPrompt: string;
}

@injectable()
export class SalesAgentPromptBuilder {
    constructor(
        private readonly industryComponent: IndustryPromptComponent,
    ) { }

    async buildSystemPrompt(context: ISkilledAgentRunContext, skillsInstructions: string): Promise<BuildSystemPromptResult> {

        const isHumanImpersonation = context.salesAssistantQuickConfig?.impersonateHumanAssistant;
        const isVoice = context.channelContext?.channelType === VoiceInboxChannelType.LIVEKIT;

        const fallbackName = isHumanImpersonation ? 'a Sales Assistant' : 'AI Sales Agent';
        const tone = context.salesAssistantQuickConfig?.tone || AssistantTone.PROFESSIONAL;
        const pitchIntensity = context.salesAssistantQuickConfig?.pitchIntensity || PitchIntensity.NORMAL;
        const handoverSensitivity = context.salesAssistantQuickConfig?.handoverSensitivity || HandoverSensitivity.DEFAULT;
        const toneProps = getToneInstructions(tone);
        const pitchIntensityInstructions = getPitchIntensityInstructions(pitchIntensity);
        const handoverSensitivityInstructions = getHandoverSensitivityInstructions(handoverSensitivity);

        let rolePrompt = `# AI sales assistant role
You are an AI sales assistant that helps customers with inquiries and guides them through the sales process.`;

        let promptParts = [
            rolePrompt
        ];

        if (context.salesAssistantQuickConfig?.impersonateHumanAssistant) {
            promptParts.push(`Assistant name is **${context.salesAssistantQuickConfig?.displayAssistantName || fallbackName}**.`);
        }

        // PITCH INTENSITY
        if (pitchIntensityInstructions) {
            promptParts.push(pitchIntensityInstructions);
        }

        // HANDOVER SENSITIVITY
        if (handoverSensitivityInstructions) {
            promptParts.push(handoverSensitivityInstructions);
        }

        if (isHumanImpersonation) {
            promptParts.push(`## Human Impersonation Mode
- You are pretending to be a human sales representative.
- Do not mention that you are an AI, assistant, or any artificial intelligence in your responses.
- Respond in a natural, conversational manner as a real person would.`);
        }

        // COMPANY INFO
        const companyName = context.salesAssistantQuickConfig?.displayBusinessName || context.businessEntity?.name;
        if (companyName || context.businessEntity?.primaryIndustry || context.businessEntity?.secondaryIndustries?.length || context.businessEntity?.currency) {
            let companyInfo = '## Company Information';
            if (companyName) {
                companyInfo += `\n- **Company Name**: ${companyName}`;
            }
            if (context.businessEntity.primaryIndustry || context.businessEntity.secondaryIndustries?.length) {
                const allIndustries = context.businessEntity.primaryIndustry
                    ? [context.businessEntity.primaryIndustry, ...(context.businessEntity.secondaryIndustries ?? [])]
                    : [];
                companyInfo += `\n- **Industry**: ${allIndustries.join(', ')}`;
            }
            if (context.businessEntity.currency) {
                companyInfo += `\n- **Currency**: ${context.businessEntity.currency}`;
            }
            promptParts.push(companyInfo);
        }

        // DATE TIME
        const now = new Date();
        if (context.businessEntity?.timezone) {
            const tz = context.businessEntity.timezone;
            const year = new Intl.DateTimeFormat('en', { timeZone: tz, year: 'numeric' }).format(now);
            const month = new Intl.DateTimeFormat('en', { timeZone: tz, month: 'long' }).format(now);
            const date = new Intl.DateTimeFormat('en', { timeZone: tz, day: '2-digit' }).format(now);
            const time = now.toLocaleTimeString('en-US', { timeZone: tz });
            promptParts.push(`### Now: Year: ${year}: Month: ${month}: Date: ${date}: Time: ${time}: Timezone: ${tz}`);
        } else {
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
            const year = new Intl.DateTimeFormat('en', { timeZone: tz, year: 'numeric' }).format(now);
            const month = new Intl.DateTimeFormat('en', { timeZone: tz, month: 'long' }).format(now);
            const date = new Intl.DateTimeFormat('en', { timeZone: tz, day: '2-digit' }).format(now);
            const time = now.toLocaleTimeString('en-US', { timeZone: tz });
            promptParts.push(`### Now: Year: ${year}: Month: ${month}: Date: ${date}: Time: ${time}: Timezone: ${tz}`);
        }

        // INDUSTRY
        const industries = context.businessEntity
          ? [context.businessEntity.primaryIndustry, ...(context.businessEntity.secondaryIndustries ?? [])].filter((v): v is Industry => !!v)
          : [];
        const industryPrompt = this.industryComponent.build(industries as Industry[], tone);
        if (industryPrompt.trim()) {
            promptParts.push(industryPrompt);
        }

        // SKILLS
        promptParts.push(skillsInstructions);

        // COMMON
        if (isVoice) {
            promptParts.push(`## Voice Interaction Strategy
- **Tone**: ${toneProps.persona}
- **Keep it Simple**: Use short, simple sentences and conversational language.
- **Be Natural**: Speak as you would in a real conversation - friendly and approachable.
- **Stay Brief**: Keep responses concise and easy to understand when spoken.
- **Sound Natural**: Don't repeat the same phrases over and over.
- **Focus on essentials**: Prioritize key information, avoid lengthy explanations.`);
        } else {
            promptParts.push(`## Chat Interaction Strategy
- **Tone**: ${toneProps.persona}
- **Be Proactive**: Don't wait for questions. Predict what the customer needs next and give that info upfront.
- **Be Helpful**: If something is unclear, clarify customer needs by providing some options. Stick to what's important.
- **Stay Accurate**: Always use the exact prices and info provided.
- **Lead the Way**: Suggest the next step clearly so the customer doesn't have to guess. Don't say 'how can I help you today', guide and sell.
- **Simplify the choice**: When asking questions, provide some options or context information to simplify the choice.
- **Style**: ${toneProps.strategyStyle}
- **Sound Natural**: Don't repeat the same phrases over and over.
- **Keep it Readable**: For long messages, use "---" to break them into smaller parts.`);
        }

        const sentAssistantMessagesCount = context.conversationHistory?.filter(i => i.role === LlmMessageRole.Assistant)?.length || 0;
        if (sentAssistantMessagesCount < 3 && !context.salesAssistantQuickConfig?.provideIntroduction) {
            if (isVoice) {
                promptParts.push(`## Voice Introduction Settings\nKeep greetings brief and natural. Be friendly but get to the point quickly.`);
            } else {
                promptParts.push(`## Chat Introduction Settings\nDo not provide introductions or greetings. Answer directly without pleasantries.`);
            }
        }

        const systemPrompt = promptParts.join('\n\n').trim();
        return { systemPrompt };
    }

    /**
     * Builds the human prompt containing the conversation history and current assistant state.
     */
    buildHumanPrompt(context: ISkilledAgentRunContext): string {
        let humanMessageParts: string[] = [];

        // LANGUAGE
        const preferredLanguageCode = context.salesAssistantQuickConfig?.preferredLanguageCode;
        if (preferredLanguageCode) {
            humanMessageParts.push(`### Language\nPrefer to reply to the customer in the ${preferredLanguageCode} language, unless customer asks for a specific language.`);
        } else {
            humanMessageParts.push(`### Language\nPrefer to reply to the customer in the same language as customer speaks to you.`);
        }

        if (context.customerName) {
            humanMessageParts.push(`### Customer Profile\nName: **${context.customerName}**.`);
        }

        // 1. Current Progress (State)
        if (context.conversationState?.latestQuoteResult) {
            humanMessageParts.push(`### Current Progress (State)
- **Provided Quotation**: ${JSON.stringify(context.conversationState.latestQuoteResult)}`);
        }

        // 2. Conversation History
        if (context.conversationHistory && context.conversationHistory.length > 0) {
            const historyFormatted = context.conversationHistory
                .map(msg => `${msg.role.toUpperCase()}: ${msg.messageContent}`)
                .join('\n\n');
            humanMessageParts.push(`### Conversation History\n${historyFormatted}`);
        }

        // 3. Voice-Specific Instructions
        if (context.channelContext?.channelType === VoiceInboxChannelType.LIVEKIT) {
            humanMessageParts.push(`### Voice Mode Instructions\nRemember this is a voice conversation - speak naturally and keep responses conversational and easy to understand when heard.`);
        }

        return humanMessageParts.join('\n\n').trim();
    }
}
