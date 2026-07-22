import { getLogger } from '@logtape/logtape';
import { tool } from 'langchain';
import { z } from 'zod';
import { BaseSkillAbstract } from './base-skill.abstract.js';
import { StructuredTool } from '@langchain/core/tools';
import { SalesSkillTools } from './sales-skills-tools.constants.js';
import { ISkilledAgentRunContext } from './sales-skill-channel-contexts.interfaces.js';
import { LivekitTool } from './simplified-order-input-tools.handler.js';
import { llm } from '@livekit/agents';

export class FaqFactsSkill extends BaseSkillAbstract {
    protected readonly logger = getLogger(FaqFactsSkill.name);
    readonly name = 'faq_facts';

    public async isActive(context: ISkilledAgentRunContext): Promise<boolean> {
        return true;
    }

    public async getInstructions(context: ISkilledAgentRunContext): Promise<string> {
        return `
### Frequently Asked Questions
- Use "${SalesSkillTools.GET_FAQ_FACTS}" to retrieve frequently asked questions and answers about the business.
- Answer customer questions using the FAQ information when relevant.
- If a question isn't covered in the FAQ, provide helpful responses based on available business information.`.trim();
    }

    public async getLangchainTools(context: ISkilledAgentRunContext): Promise<StructuredTool[]> {
        return [
            this.createGetFAQLangchainTool(context)
        ];
    }

    public async getLivekitTools(context: ISkilledAgentRunContext): Promise<LivekitTool[]> {
        return [
            this.createGetFAQLivekitTool(context)
        ];
    }

    private createGetFAQLangchainTool(context: ISkilledAgentRunContext) {
        return tool(
            async () => {
                this.logger.debug('Invoking getFAQ tool');
                return {
                    faq: 'No FAQ information available. The business knowledge base is managed through sales assistant skills.'
                };
            },
            {
                name: SalesSkillTools.GET_FAQ_FACTS,
                description: "Returns frequently asked questions and answers about the business.",
                schema: z.object({}),
            }
        );
    }

    private createGetFAQLivekitTool(context: ISkilledAgentRunContext) {
        return {
            name: SalesSkillTools.GET_FAQ_FACTS,
            tool: llm.tool({
                name: SalesSkillTools.GET_FAQ_FACTS,
                description: "Returns frequently asked questions and answers about the business.",
                execute: async () => {
                    this.logger.debug('Invoking getFAQ tool');
                    return {
                        faq: 'No FAQ information available. The business knowledge base is managed through sales assistant skills.'
                    };
                }
            })
        };
    }
}
