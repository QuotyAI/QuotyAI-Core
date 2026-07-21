import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { DynamicRunnerService } from '../../../services/dynamic-runner.service.js';
import { BaseSkillAbstract } from './base-skill.abstract.js';
import { StructuredTool } from '@langchain/core/tools';
import { SalesSkillTools } from './sales-skills-tools.constants.js';
import { ISkilledAgentRunContext, CompleteOrderCheckResult, CheckAvailabilityResult } from './sales-skill-channel-contexts.interfaces.js';
import { LivekitTool, SimplifiedOrderInputToolsHandler } from './simplified-order-input-tools.handler.js';
import { CalendarHandler } from './calendar.handler.js';
import { PricingHandler } from './pricing.handler.js';
import { OrderValidationResult, QuoteResult } from '../../../collections/common.collections.js';
import { SkillsService } from '../../../services/assistants/sales-assistant-skills.service.js';
import { LOCKED_SKILL_NAMES, SkillNodeLoader, SalesAssistantLockedSkillResource } from '../../../schemas/enums.schema.js';

@injectable()
export class OrderSkill extends BaseSkillAbstract {
    protected readonly logger = getLogger(OrderSkill.name);
    readonly name = 'order';

    constructor(
        private readonly dynamicRunnerService: DynamicRunnerService,
        private readonly pricingHandler: PricingHandler,
        private readonly calendarHandler: CalendarHandler,
        private readonly toolHandler: SimplifiedOrderInputToolsHandler,
        private readonly domainService: SkillsService,
    ) {
        super();
    }

    public async isActive(): Promise<boolean> {
        return true;
    }

    public async getInstructions(): Promise<string> {
        return `
### Finalizing Order
1. Once the customer is ready to proceed, call "${SalesSkillTools.CAN_ORDER}" with all collected details to perform parameter validation, pricing calculation, and availability check.
2. If validation passes, immediately follow up with "${SalesSkillTools.CONFIRM_ORDER}" to finalize the transaction.
3. Clearly explain the order status or any final requirements to the user.
4. If there is not enough information to process the order or there is incorrect information in the parameters, the tools will return follow-up instructions to gather the necessary details.`.trim();
    }

    public async getLangchainTools(context: ISkilledAgentRunContext): Promise<StructuredTool[]> {
        if (!(await this.hasRequiredSkills(context))) return [];
        return [
            this.createCanOrderLangchainTool(context),
            this.createConfirmOrderLangchainTool(context),
        ];
    }

    public async getLivekitTools(context: ISkilledAgentRunContext): Promise<LivekitTool[]> {
        if (!(await this.hasRequiredSkills(context))) return [];
        return [
            this.createCanOrderLivekitTool(context),
            this.createConfirmOrderLivekitTool(context),
        ];
    }

    private async hasRequiredSkills(context: ISkilledAgentRunContext): Promise<boolean> {
        const tenantId = context.tenantId;
        const businessEntityId = context.businessEntity._id;
        const hasPricing = await this.domainService.hasSkillFile(
            tenantId, businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.PRICING_FORMULA],
            SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
        );
        const hasScheduling = await this.domainService.hasSkillFile(
            tenantId, businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.SCHEDULING_FUNCTION],
            SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
        );
        const hasOrderSchema = await this.domainService.hasSkillFile(
            tenantId, businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA],
            SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON,
        );
        return hasPricing && hasScheduling && hasOrderSchema;
    }

    private async performOrderCheck(context: ISkilledAgentRunContext, orderInput: Record<string, unknown>): Promise<CompleteOrderCheckResult> {
        const tenantId = context.tenantId;
        const businessEntityId = context.businessEntity._id;
        let quoteResult: QuoteResult | undefined;
        let orderValidationResult: OrderValidationResult | undefined;
        let checkAvailability: CheckAvailabilityResult | undefined;

        const validationCode = await this.domainService.findSkillFileContent(
            tenantId, businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_VALIDATION_FUNCTION],
            SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
        );
        const orderTsSchema = await this.domainService.findSkillFileContent(
            tenantId, businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA],
            SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS,
        );

        if (validationCode && orderTsSchema) {
            orderValidationResult = await this.dynamicRunnerService.executeOrderValidationFunction(
                validationCode, orderTsSchema, orderInput,
            );
        }

        if (context.salesAssistantQuickConfig?.canQuote) {
            quoteResult = await this.pricingHandler.calculatePrice(context, orderInput);
        }

        if ((quoteResult?.errors?.length || 0) > 0 || (orderValidationResult?.errors?.length || 0) > 0) {
            return { order: orderValidationResult, pricing: quoteResult, canOrder: false };
        }

        if (context.salesAssistantQuickConfig?.checkExternalAvailability) {
            const schedulingCode = await this.domainService.findSkillFileContent(
                tenantId, businessEntityId,
                LOCKED_SKILL_NAMES[SkillNodeLoader.SCHEDULING_FUNCTION],
                SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
            );
            if (schedulingCode && orderTsSchema) {
                checkAvailability = await this.calendarHandler.checkAvailability(
                    context, orderInput, schedulingCode, orderTsSchema,
                );
                if (!checkAvailability.available) {
                    return { availability: checkAvailability, canOrder: false };
                }
            }
        }

        return { order: orderValidationResult, pricing: quoteResult, availability: checkAvailability, canOrder: true };
    }

    private async performCompleteOrder(context: ISkilledAgentRunContext, orderInput: Record<string, unknown>) {
        const checkResult = await this.performOrderCheck(context, orderInput);
        if (!checkResult.canOrder) {
            return { error: 'Order validation failed.', validationErrors: checkResult.order?.errors || checkResult.pricing?.errors || [] };
        }

        const pricingResult = checkResult.pricing;
        let description = '';
        if (orderInput.orderInputInNaturalLanguage) {
            description = `${orderInput.orderInputInNaturalLanguage}.\n`;
        }
        if (pricingResult && (pricingResult.total || 0) > 0) {
            description += `Total Price: ${pricingResult.total}`;
            if (context.businessEntity?.currency) description += ` ${context.businessEntity.currency}`;
        }

        if (context.salesAssistantQuickConfig?.makeReservations) {
            const summary = context.salesAssistantQuickConfig?.displayBusinessName || context.businessEntity?.name || 'Order Confirmation';
            const schedulingCode = await this.domainService.findSkillFileContent(
                context.tenantId, context.businessEntity._id,
                LOCKED_SKILL_NAMES[SkillNodeLoader.SCHEDULING_FUNCTION],
                SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
            );
            const orderTsSchema = await this.domainService.findSkillFileContent(
                context.tenantId, context.businessEntity._id,
                LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA],
                SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS,
            );
            if (schedulingCode && orderTsSchema) {
                const reservation = await this.calendarHandler.makeReservation(
                    context, orderInput, summary, description, schedulingCode, orderTsSchema,
                );
                return reservation.eventCreated
                    ? { success: true, message: 'Order has been confirmed' }
                    : { success: false, message: "Couldn't confirm order" };
            }
        }

        return { success: true, message: 'Order has been accepted.' };
    }

    public createCanOrderLangchainTool(context: ISkilledAgentRunContext) {
        return this.toolHandler.createLangchainToolWithOrderInput(
            context, SalesSkillTools.CAN_ORDER,
            'Performs parameter validation, pricing calculation, and scheduling availability check.',
            async (ctx, orderInput) => this.performOrderCheck(ctx, orderInput!),
        );
    }

    public createConfirmOrderLangchainTool(context: ISkilledAgentRunContext) {
        return this.toolHandler.createLangchainToolWithOrderInput(
            context, SalesSkillTools.CONFIRM_ORDER,
            'Finalizes the order or booking by creating a confirmation entry and calendar event.',
            async (ctx, orderInput) => this.performCompleteOrder(ctx, orderInput!),
        );
    }

    public createCanOrderLivekitTool(context: ISkilledAgentRunContext) {
        return this.toolHandler.createLivekitToolWithOrderInput(
            context, SalesSkillTools.CAN_ORDER,
            'Performs parameter validation, pricing calculation, and scheduling availability check.',
            async (ctx, orderInput) => this.performOrderCheck(ctx, orderInput!),
        );
    }

    public createConfirmOrderLivekitTool(context: ISkilledAgentRunContext) {
        return this.toolHandler.createLivekitToolWithOrderInput(
            context, SalesSkillTools.CONFIRM_ORDER,
            'Finalizes the order or booking by creating a confirmation entry and calendar event.',
            async (ctx, orderInput) => this.performCompleteOrder(ctx, orderInput!),
        );
    }
}
