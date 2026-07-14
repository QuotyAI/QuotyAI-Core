export class SalesSkillTools {
    static readonly GET_FAQ_FACTS = 'getFAQFacts';
    static readonly GET_AVAILABLE_OFFERINGS = 'getAvailableOfferings';
    static readonly CALCULATE_TOTAL = 'calculateTotal';
    static readonly CHECK_AVAILABILITY = 'checkAvailability';
    static readonly CAN_ORDER = 'canOrder';
    static readonly CONFIRM_ORDER = 'confirmOrder';
    static readonly SEND_ATTACHMENTS = 'sendAttachments';
    static readonly GET_CURATED_EXAMPLES = 'getCuratedExamples';
    static readonly HANDOVER_REQUEST = 'handoverRequest';
    static readonly TRIGGER_EVOLUTION_ANALYSIS = 'triggerEvolutionAnalysis';
    static readonly GET_IMPROVEMENT_INSIGHTS = 'getImprovementInsights';
    static readonly GET_SUGGESTIONS_BY_TYPE = 'getSuggestionsByType';

    static readonly ALL = [
        SalesSkillTools.GET_FAQ_FACTS,
        SalesSkillTools.GET_AVAILABLE_OFFERINGS,
        SalesSkillTools.CALCULATE_TOTAL,
        SalesSkillTools.CHECK_AVAILABILITY,
        SalesSkillTools.CAN_ORDER,
        SalesSkillTools.CONFIRM_ORDER,
        SalesSkillTools.SEND_ATTACHMENTS,
        SalesSkillTools.GET_CURATED_EXAMPLES,
        SalesSkillTools.HANDOVER_REQUEST,
        SalesSkillTools.TRIGGER_EVOLUTION_ANALYSIS,
        SalesSkillTools.GET_IMPROVEMENT_INSIGHTS,
        SalesSkillTools.GET_SUGGESTIONS_BY_TYPE
    ] as const;
}

export type SalesSkillToolName = typeof SalesSkillTools.ALL[number];
