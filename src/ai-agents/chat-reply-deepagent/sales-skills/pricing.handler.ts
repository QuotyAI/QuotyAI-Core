import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { QuoteResult } from '../../../collections/common.collections.js';
import { DynamicRunnerService } from '../../../services/dynamic-runner.service.js';
import { ISkilledAgentRunContext } from './sales-skill-channel-contexts.interfaces.js';
import { SkillsService } from '../../../services/assistants/sales-assistant-skills.service.js';
import { LOCKED_SKILL_NAMES, SkillNodeLoader, SalesAssistantLockedSkillResource } from '../../../schemas/enums.schema.js';

@injectable()
export class PricingHandler {
    constructor(
        private readonly dynamicRunnerService: DynamicRunnerService,
        private readonly domainService: SkillsService,
    ) {}

    async calculatePrice(
        context: ISkilledAgentRunContext,
        orderInput: Record<string, unknown>,
    ): Promise<QuoteResult> {
        const tenantId = context.tenantId;
        const businessEntityId = context.businessEntity._id;

        const pricingCode = await this.domainService.findSkillFileContent(
            tenantId, businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.PRICING_FORMULA],
            SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
        );
        const orderTsSchema = await this.domainService.findSkillFileContent(
            tenantId, businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA],
            SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS,
        );

        if (!pricingCode || !orderTsSchema) {
            return { errors: [{ code: 'MISSING_CONFIG', message: 'Pricing configuration missing' }] };
        }

        return await this.dynamicRunnerService.executePricingFunction(pricingCode, orderTsSchema, orderInput);
    }

    isPricingAvailable(context: ISkilledAgentRunContext): boolean {
        return !!context.salesAssistantQuickConfig?.canQuote;
    }

    async hasPricingSkill(tenantId: ObjectId, businessEntityId: ObjectId): Promise<boolean> {
        return this.domainService.hasSkillFile(
            tenantId, businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.PRICING_FORMULA],
            SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
        );
    }

    async hasOrderSchema(tenantId: ObjectId, businessEntityId: ObjectId): Promise<boolean> {
        return this.domainService.hasSkillFile(
            tenantId, businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA],
            SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON,
        );
    }
}
