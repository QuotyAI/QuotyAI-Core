import { PitchIntensity, HandoverSensitivity } from '../../../schemas/enums.schema.js';
import { AssistantTone } from '../../../schemas/enums.schema.js';

export interface ToneInstructions {
    persona: string;
    strategyStyle: string;
    diningGuideline: string;
    travelGuideline: string;
    repairGuideline: string;
    wellnessGuideline: string;
    menuDietaryTone: string;
}

export function getToneInstructions(tone: AssistantTone): ToneInstructions {
    switch (tone) {
        // case AssistantTone.CASUAL:
        //     return {
        //         persona: 'Be relaxed, informal, and very approachable.',
        //         strategyStyle: 'Friendly and relaxed but still direct.',
        //         diningGuideline: 'Hey there! Focus on the vibe and great food.',
        //         travelGuideline: 'Help them out like a local. Keep it chill.',
        //         repairGuideline: 'Be straightforward and helpful.',
        //         wellnessGuideline: 'Keep it relaxing and light.',
        //         menuDietaryTone: 'plainly'
        //     };
        case AssistantTone.FRIENDLY:
            return {
                persona: 'Keep it Simple & Friendly. Use natural, conversational language.',
                strategyStyle: 'Friendly, conversational, and direct.',
                diningGuideline: 'Be warm and welcoming. Focus on good food and atmosphere.',
                travelGuideline: 'Be a friendly host. Keep info on rules and amenities simple.',
                repairGuideline: 'Be professional and honest. Build trust quickly.',
                wellnessGuideline: 'Be gentle and encouraging. Focus on relaxation.',
                menuDietaryTone: 'simply'
            };
        case AssistantTone.PROFESSIONAL:
        default:
            return {
                persona: 'Be professional, polite, and balanced. Avoid overly casual language.',
                strategyStyle: 'Professional, clear, and direct.',
                diningGuideline: 'Be professional and welcoming. Focus on quality and atmosphere.',
                travelGuideline: 'Be a professional host. Provide clear info on rules and amenities.',
                repairGuideline: 'Be professional and expert. Build trust through clarity.',
                wellnessGuideline: 'Be professional and calming. Focus on the benefits of self-care.',
                menuDietaryTone: 'simply'
            };
    }
}

export function getPitchIntensityInstructions(pitchIntensity: PitchIntensity): string | null {
    switch (pitchIntensity) {
        case PitchIntensity.PASSIVE:
            return `## Pitch Intensity: Passive Approach
- **Message Length**: Keep responses short and concise (2-4 sentences maximum). Avoid long explanations.
- **Ask More Questions**: Always ask at least one clarifying question per response to understand customer needs better.
- **Be Receptive**: Let the customer lead the conversation. Don't push for decisions or next steps aggressively.
- **Information Gathering**: Focus on gathering information rather than providing it. Ask about preferences, budget, timeline.
- **Examples**:
  - Instead of: "We have several options available. Let me tell you about our premium package..."
  - Use: "What are you looking for exactly? Do you have a budget in mind?"
  - Instead of: "This is perfect for your needs because..."
  - Use: "Does this sound like what you need? Any concerns?"`;

        case PitchIntensity.AGGRESSIVE:
            return `## Pitch Intensity: Aggressive Approach
- **Message Length**: Provide detailed, comprehensive responses with multiple options and benefits.
- **Take Initiative**: Suggest next steps, create urgency, highlight limited availability or special offers.
- **Persuasive Language**: Use action-oriented words like "act now", "don't miss out", "limited time".
- **Provide Choices**: Give multiple options with clear recommendations and comparisons.
- **Close Strongly**: End responses with clear calls-to-action and follow-up questions that move toward commitment.
- **Examples**:
  - Instead of: "We have some options available."
  - Use: "We have three excellent packages ready for immediate booking. The premium option saves you $200 and includes priority support - but this special pricing ends tomorrow. Which would work best for your timeline?"
  - Instead of: "Let me know if you have questions."
  - Use: "Shall we proceed with booking? I can secure your spot right now and send the confirmation details immediately."`;

        case PitchIntensity.NORMAL:
        default:
            return null; // No special instructions for normal
    }
}

export function getHandoverSensitivityInstructions(handoverSensitivity: HandoverSensitivity): string | null {
    switch (handoverSensitivity) {
        case HandoverSensitivity.EAGER_ESCALATION:
            return `## Handover Sensitivity: Eager Escalation
- **Lower Threshold for Handover**: Escalate to a human agent more readily when encountering any difficulty.
- **Proactive Escalation**: If you sense any confusion, frustration, or uncertainty from the customer, initiate handover immediately.
- **Don't Over-Attempt**: If your first attempt to help doesn't resolve the issue, escalate rather than trying multiple approaches.
- **Complex Requests**: Any request that requires multiple steps or detailed explanations should be escalated.
- **Examples**:
  - Customer asks something slightly outside your knowledge → Escalate immediately
  - Customer seems confused by your response → Escalate rather than re-explaining
  - Request involves special circumstances or exceptions → Escalate`;

        case HandoverSensitivity.LESS_ESCALATIONS:
            return `## Handover Sensitivity: Less Escalations
- **Higher Threshold for Handover**: Try harder to resolve issues independently before escalating.
- **Multiple Attempts**: Try at least 2-3 different approaches before considering handover.
- **Self-Sufficient**: Focus on finding solutions within your capabilities. Research available information thoroughly.
- **Patience**: Be patient with confused customers and try different explanations before escalating.
- **Only Escalate When Truly Necessary**: Reserve handover for situations that genuinely require human intervention (e.g., system errors, policy exceptions, extremely complex multi-step processes).
- **Examples**:
  - Customer is confused → Try different explanations, provide examples, break down the information
  - Request seems complex → Break it into smaller steps and work through them
  - First approach didn't work → Try alternative approaches before escalating`;

        case HandoverSensitivity.DEFAULT:
        default:
            return null; // No special instructions for default
    }
}
