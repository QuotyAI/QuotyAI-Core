import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { tool } from 'langchain';
import { z } from 'zod';
import { BaseSkillAbstract } from './base-skill.abstract.js';
import { StructuredTool } from '@langchain/core/tools';
import { DialogsService } from '../../../services/dialogs.service.js';
import { SalesSkillTools } from './sales-skills-tools.constants.js';
import { ISkilledAgentRunContext } from './sales-skill-channel-contexts.interfaces.js';
import { LivekitTool } from './simplified-order-input-tools.handler.js';
import { VoiceInboxChannelType } from '../../../schemas/enums.schema.js';

@injectable()
export class CuratedExamplesSkill extends BaseSkillAbstract {
    protected readonly logger = getLogger(CuratedExamplesSkill.name);
    readonly name = 'curated_examples';

    constructor(
        private readonly dialogsService: DialogsService
    ) {
        super();
    }

    public async isActive(context: ISkilledAgentRunContext): Promise<boolean> {
        // Active only if there are curated examples available
        try {
            const isChat = context.channelContext?.channelType !== VoiceInboxChannelType.LIVEKIT;
            const totalExamples = await this.getTotalExamplesCount(context);
            return isChat && (totalExamples > 0);
        } catch (error) {
            this.logger.error('Failed to check curated examples count', error as Error);
            return false;
        }
    }

    public async getInstructions(context: ISkilledAgentRunContext): Promise<string> {
        try {
            const totalExamples = await this.getTotalExamplesCount(context);

            if (totalExamples <= 5) {
                // Include all examples directly in instructions
                const examples = await this.dialogsService.getCuratedDialogExamplesByBusinessEntity(
                    context.businessEntity._id!.toString(),
                    context.tenantId,
                );

                const examplesContent = examples
                    .map(example => {
                        const content = [
                            `User: ${example.userMessage || 'N/A'}`,
                            `Agent: ${example.agentResponse || 'N/A'}`
                        ].join('\n');
                        return content;
                    })
                    .filter(content => content.trim())
                    .join('\n---\n');

                return `
### Curated Dialog Examples
${examplesContent}

Use these examples to guide your responses when similar customer interactions occur.`.trim();
            } else {
                // Use tool for larger datasets
                return `
### Curated Dialog Examples
- Use "${SalesSkillTools.GET_CURATED_EXAMPLES}" to retrieve relevant conversation examples and responses from the curated dialog database (${totalExamples} examples available).
- Use this tool to find similar customer interactions or responses that can help guide your replies.
- Provide the query parameter with relevant keywords from the customer's message.`.trim();
            }
        } catch (error) {
            this.logger.error('Failed to get instructions for curated examples', error as Error);
            return `
### Curated Dialog Examples
Conversation examples are available but could not be loaded.`.trim();
        }
    }

    public async getLangchainTools(context: ISkilledAgentRunContext): Promise<StructuredTool[]> {
        try {
            const totalExamples = await this.getTotalExamplesCount(context);
            if (totalExamples >= 5) {
                return [this.createGetCuratedExamplesTool(context)];
            }
            return []; // Don't provide tool if examples are included in instructions
        } catch (error) {
            this.logger.error('Failed to get tools for curated examples', error as Error);
            return [];
        }
    }

    public async getLivekitTools(context: ISkilledAgentRunContext): Promise<LivekitTool[]> {
        return [];
    }

    private async getTotalExamplesCount(context: ISkilledAgentRunContext): Promise<number> {
        return await this.dialogsService.countCuratedDialogExamplesByBusinessEntity(
            context.businessEntity._id!.toString(),
            context.tenantId,
        );
    }

    private createGetCuratedExamplesTool(context: ISkilledAgentRunContext) {
        return tool(
            async ({ query }: { query: string }) => {
                this.logger.debug('Invoking getCuratedExamples tool', { query });
                try {
                    const examples = await this.dialogsService.searchCuratedDialogExamplesSemanticallyWithScoreFusion(
                        context.tenantId,
                        query,
                        { businessEntityId: context.businessEntity._id!.toString() }
                    );

                    if (examples.length === 0) {
                        return 'No relevant curated dialog examples found for the query.';
                    }

                    const examplesContent = examples
                        .slice(0, 5) // Limit to top 5 most relevant examples
                        .map(example => {
                            const content = [
                                `User: ${example.userMessage || 'N/A'}`,
                                `Agent: ${example.agentResponse || 'N/A'}`
                            ].join('\n');
                            return content;
                        })
                        .filter(content => content.trim())
                        .join('\n---\n');

                    return `Found ${examples.length} relevant examples:\n\n${examplesContent}`;
                } catch (error) {
                    this.logger.debug('Failed getCuratedExamples tool', { error: error instanceof Error ? error.message : String(error) });
                    return { error: error instanceof Error ? error.message : String(error) };
                }
            },
            {
                name: SalesSkillTools.GET_CURATED_EXAMPLES,
                description: "Search for relevant conversation examples from the curated dialog database to help guide responses.",
                schema: z.object({
                    query: z.string().describe("Customer's message to search for relevant examples")
                }),
            }
        );
    }
}
