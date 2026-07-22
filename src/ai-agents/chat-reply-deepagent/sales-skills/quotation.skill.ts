import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { tool } from 'langchain';
import { z } from 'zod';
import { BaseSkillAbstract } from './base-skill.abstract.js';
import { StructuredTool } from '@langchain/core/tools';
import { SalesSkillTools } from './sales-skills-tools.constants.js';
import { ISkilledAgentRunContext } from './sales-skill-channel-contexts.interfaces.js';
import { SimplifiedOrderInputToolsHandler } from './simplified-order-input-tools.handler.js';
import { PricingHandler } from './pricing.handler.js';
import { LivekitTool } from './simplified-order-input-tools.handler.js';
import { llm } from '@livekit/agents';

@injectable()
export class QuotationSkill extends BaseSkillAbstract {
    readonly name = 'quotation';
    protected readonly logger = getLogger(QuotationSkill.name);

    constructor(
        private readonly pricingHandler: PricingHandler,
        private readonly toolHandler: SimplifiedOrderInputToolsHandler,
    ) {
        super();
    }

    public async isActive(context: ISkilledAgentRunContext): Promise<boolean> {
        if (!context.salesAssistantQuickConfig?.canQuote) return false;

        const hasPricingCode = await this.pricingHandler.hasPricingSkill(
            context.tenantId, context.businessEntity._id,
        );
        const hasOrderSchema = await this.pricingHandler.hasOrderSchema(
            context.tenantId, context.businessEntity._id,
        );

        return hasPricingCode && hasOrderSchema;
    }

    public async getInstructions(): Promise<string> {
        return `
### Pricing and Quotation
1. Use "${SalesSkillTools.CALCULATE_TOTAL}" to provide quotation.
2. Always explain the pricing breakdown to the customer.
3. If there is not enough information to calculate the price, the tool will return follow-up instructions to gather the necessary details.`.trim();
    }

    public async getLangchainTools(context: ISkilledAgentRunContext): Promise<StructuredTool[]> {
        return [this.createCalculateTotalLangchainTool(context)];
    }

    public async getLivekitTools(context: ISkilledAgentRunContext): Promise<LivekitTool[]> {
        return [this.createCalculateTotalLivekitTool(context)];
    }

    private createCalculateTotalLangchainTool(context: ISkilledAgentRunContext): StructuredTool {
        return tool(
            async ({ orderParameters }: { orderParameters: Record<string, unknown> }) => {
                this.logger.debug('Calculating total for order', { orderParameters });
                const quoteResult = await this.pricingHandler.calculatePrice(context, orderParameters);

                if (quoteResult.errors && quoteResult.errors.length > 0) {
                    return { errors: quoteResult.errors, instructions: 'Fix the issues above and try again.' };
                }

                if (context.conversationState) {
                    context.conversationState.latestCustomerOrderInputParameters = orderParameters;
                }

                return {
                    total: quoteResult.total,
                    breakdown: quoteResult.pricingCalculationBacktrace,
                    instructions: `Quote provided: ${quoteResult.total}. Inform the customer about the total price and ask if they want to proceed.`,
                };
            },
            {
                name: SalesSkillTools.CALCULATE_TOTAL,
                description: 'Calculate the total price for the customer order based on the provided parameters.',
                schema: z.object({
                    orderParameters: z.record(z.string(), z.unknown()).describe('Order parameters extracted from the conversation'),
                }),
            },
        );
    }

    private createCalculateTotalLivekitTool(context: ISkilledAgentRunContext): LivekitTool {
        return {
            name: SalesSkillTools.CALCULATE_TOTAL,
            tool: llm.tool({
                name: SalesSkillTools.CALCULATE_TOTAL,
                description: 'Calculate the total price for the customer order based on the provided parameters.',
                execute: async (_input: unknown, { ctx }: llm.ToolOptions<Record<string, unknown>>): Promise<string> => {
                    const runCtx = ctx as unknown as ISkilledAgentRunContext;
                    const orderInput = (runCtx.extractedOrderInputForToolUse as Record<string, unknown>) || {};
                    const quoteResult = await this.pricingHandler.calculatePrice(context, orderInput);

                    if (quoteResult.errors && quoteResult.errors.length > 0) {
                        return JSON.stringify({ errors: quoteResult.errors, instructions: 'Fix the issues above and try again.' });
                    }

                    if (context.conversationState) {
                        context.conversationState.latestCustomerOrderInputParameters = orderInput;
                    }

                    return JSON.stringify({
                        total: quoteResult.total,
                        breakdown: quoteResult.pricingCalculationBacktrace,
                        instructions: `Quote provided: ${quoteResult.total}. Inform the customer about the total price and ask if they want to proceed.`,
                    });
                },
            }),
        };
    }
}
