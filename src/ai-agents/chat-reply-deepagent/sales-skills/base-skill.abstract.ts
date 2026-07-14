import { StructuredTool } from '@langchain/core/tools';
import { ISkilledAgentRunContext } from './sales-skill-channel-contexts.interfaces.js';
import { AiOrderInputExtractionFromDialogAgentService } from '../ai-agents-in-tools/ai-order-input-extraction-from-dialog.agent.js';
import { getLogger, Logger } from '@logtape/logtape';
import { tool } from 'langchain';
import { LivekitTool } from './simplified-order-input-tools.handler.js';

export interface BaseSkill {
    /**
     * Unique identifier for the skill
     */
    readonly name: string;

    /**
     * Determines if this skill should be active for the current context
     */
    isActive(context: ISkilledAgentRunContext): Promise<boolean>;

    /**
     * Returns the system prompt instructions for this skill based on the current context
     */
    getInstructions(context: ISkilledAgentRunContext): Promise<string>;

    /**
     * Returns the tools provided by this skill based on the current context
     */
    getLangchainTools(context: ISkilledAgentRunContext): Promise<StructuredTool[]>;

    /**
     * Returns the tools provided by this skill based on the current context
     */
    getLivekitTools(context: ISkilledAgentRunContext): Promise<LivekitTool[]>;
}

export abstract class BaseSkillAbstract implements BaseSkill {
    abstract readonly name: string;

    protected abstract logger: Logger;
    
    protected orderExtractionService?: AiOrderInputExtractionFromDialogAgentService;

    public abstract isActive(context: ISkilledAgentRunContext): Promise<boolean>;

    public abstract getInstructions(context: ISkilledAgentRunContext): Promise<string>;

    public abstract getLangchainTools(context: ISkilledAgentRunContext): Promise<StructuredTool[]>;

    public abstract getLivekitTools(context: ISkilledAgentRunContext): Promise<LivekitTool[]>;

    protected validateOrderInput(context: ISkilledAgentRunContext): { error?: string; orderInput?: any } {
        if (!context.conversationState) {
            return { error: 'No conversation state found in context' };
        }

        const orderInput = context.conversationState.latestCustomerOrderInputParameters;
        if (!orderInput) {
            return { error: 'No order input parameters found in context' };
        }

        return { orderInput };
    }
}
