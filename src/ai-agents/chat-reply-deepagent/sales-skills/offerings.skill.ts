import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { tool } from 'langchain';
import { z } from 'zod';
import { BaseSkillAbstract } from './base-skill.abstract.js';
import { StructuredTool } from '@langchain/core/tools';
import { SalesSkillTools } from './sales-skills-tools.constants.js';
import { ISkilledAgentRunContext } from './sales-skill-channel-contexts.interfaces.js';
import { LivekitTool } from './simplified-order-input-tools.handler.js';
import { llm } from '@livekit/agents';
import { SkillsService } from '../../../services/assistants/sales-assistant-skills.service.js';
import { LOCKED_SKILL_NAMES, SkillNodeLoader, SalesAssistantLockedSkillResource } from '../../../schemas/enums.schema.js';

@injectable()
export class OfferingsSkill extends BaseSkillAbstract {
    protected readonly logger = getLogger(OfferingsSkill.name);
    readonly name = 'offerings';

    constructor(
        private readonly domainService: SkillsService,
    ) {
        super();
    }

    public async isActive(context: ISkilledAgentRunContext): Promise<boolean> {
        return this.domainService.hasSkillFile(
            context.tenantId, context.businessEntity._id,
            LOCKED_SKILL_NAMES[SkillNodeLoader.OFFERINGS_SCHEMA],
            SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON,
        );
    }

    public async getInstructions(context: ISkilledAgentRunContext): Promise<string> {
        const hasPricingParameters = !!context.conversationState?.latestCustomerOrderInputParameters;

        if (hasPricingParameters) {
            return `
### Business Offerings 
- Use "${SalesSkillTools.GET_AVAILABLE_OFFERINGS}" to retrieve the complete list of business offerings.
- Present offerings clearly and help customers understand their options.`.trim();
        }

        const offeringsSchema = await this.domainService.findSkillFileContent(
            context.tenantId, context.businessEntity._id,
            LOCKED_SKILL_NAMES[SkillNodeLoader.OFFERINGS_SCHEMA],
            SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON,
        );

        if (!offeringsSchema) {
            return `
### Business Offerings
- Present offerings clearly and help customers understand their options.`.trim();
        }

        return `
### Business Offerings
- Present offerings clearly and help customers understand their options.
- Available offerings schema:
\`\`\`json
${offeringsSchema}
\`\`\``.trim();
    }

    public async getLangchainTools(context: ISkilledAgentRunContext): Promise<StructuredTool[]> {
        const hasPricingParameters = !!context.conversationState?.latestCustomerOrderInputParameters;
        if (!hasPricingParameters) return [];

        const offeringsSchema = await this.domainService.findSkillFileContent(
            context.tenantId, context.businessEntity._id,
            LOCKED_SKILL_NAMES[SkillNodeLoader.OFFERINGS_SCHEMA],
            SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON,
        );
        if (!offeringsSchema) return [];

        return [this.createGetAvailableOfferingsLangchainTool(offeringsSchema)];
    }

    public async getLivekitTools(context: ISkilledAgentRunContext): Promise<LivekitTool[]> {
        const hasPricingParameters = !!context.conversationState?.latestCustomerOrderInputParameters;
        if (!hasPricingParameters) return [];

        const offeringsSchema = await this.domainService.findSkillFileContent(
            context.tenantId, context.businessEntity._id,
            LOCKED_SKILL_NAMES[SkillNodeLoader.OFFERINGS_SCHEMA],
            SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON,
        );
        if (!offeringsSchema) return [];

        return [this.createGetAvailableOfferingsLivekitTool(offeringsSchema)];
    }

    private createGetAvailableOfferingsLangchainTool(offeringsSchema: string): StructuredTool {
        return tool(
            async () => {
                this.logger.debug('Invoking getAvailableOfferings tool');
                try {
                    const parsed = JSON.parse(offeringsSchema);
                    this.logger.debug('Completed getAvailableOfferings tool successfully');
                    return parsed;
                } catch (error) {
                    this.logger.debug('Failed getAvailableOfferings tool', { error: error instanceof Error ? error.message : String(error) });
                    return { error: error instanceof Error ? error.message : String(error) };
                }
            },
            {
                name: SalesSkillTools.GET_AVAILABLE_OFFERINGS,
                description: 'Returns the complete business offerings schema.',
                schema: z.object({}),
            }
        );
    }

    private createGetAvailableOfferingsLivekitTool(offeringsSchema: string): LivekitTool {
        return {
            name: SalesSkillTools.GET_AVAILABLE_OFFERINGS,
            tool: llm.tool({
                name: SalesSkillTools.GET_AVAILABLE_OFFERINGS,
                description: 'Returns the complete business offerings schema.',
                execute: async (): Promise<string> => {
                    this.logger.debug('Invoking getAvailableOfferings tool');
                    try {
                        const parsed = JSON.parse(offeringsSchema);
                        this.logger.debug('Completed getAvailableOfferings tool successfully');
                        return JSON.stringify(parsed);
                    } catch (error) {
                        this.logger.debug('Failed getAvailableOfferings tool', { error: error instanceof Error ? error.message : String(error) });
                        return JSON.stringify({ error: error instanceof Error ? error.message : String(error) });
                    }
                }
            })
        };
    }
}
