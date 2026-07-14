import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { tool } from 'langchain';
import { z } from 'zod';
import { BaseSkillAbstract } from './base-skill.abstract.js';
import { StructuredTool } from '@langchain/core/tools';
import { SalesSkillTools } from './sales-skills-tools.constants.js';
import { ISkilledAgentRunContext, CheckAvailabilityResult } from './sales-skill-channel-contexts.interfaces.js';
import { CalendarHandler } from './calendar.handler.js';
import { LivekitTool } from './simplified-order-input-tools.handler.js';
import { SalesAssistantSkillsService } from '../../../services/assistants/sales-assistant-skills.service.js';
import { LOCKED_SKILL_NAMES, SkillNodeLoader, SalesAssistantLockedSkillResource } from '../../../schemas/enums.schema.js';
import { llm } from '@livekit/agents';

@injectable()
export class SchedulingSkill extends BaseSkillAbstract {
    protected readonly logger = getLogger(SchedulingSkill.name);
    readonly name = 'scheduling';

    constructor(
        private readonly calendarHandler: CalendarHandler,
        private readonly domainService: SalesAssistantSkillsService,
    ) {
        super();
    }

    public async isActive(context: ISkilledAgentRunContext): Promise<boolean> {
        const calendar = this.calendarHandler.getGoogleCalendar(context);
        if (!calendar?.calendarId) return false;
        if (!context.assistant.quickConfig?.checkExternalAvailability) return false;

        return this.domainService.hasSkillFile(
            context.tenantId, context.assistant.businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.SCHEDULING_FUNCTION],
            SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
        );
    }

    public async getInstructions(): Promise<string> {
        return `
### Availability
1. Call "${SalesSkillTools.CHECK_AVAILABILITY}" to verify slot/range availability.
2. If the customer mentions a specific day, check availability for that day even if they haven't explicitly asked to check availability.
3. If there is not enough information to check availability or there is incorrect information in the parameters, the tool will return follow-up instructions to gather the necessary details.`.trim();
    }

    public async getLangchainTools(context: ISkilledAgentRunContext): Promise<StructuredTool[]> {
        const schedulingCode = await this.domainService.findSkillFileContent(
            context.tenantId, context.assistant.businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.SCHEDULING_FUNCTION],
            SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
        );
        const orderTsSchema = await this.domainService.findSkillFileContent(
            context.tenantId, context.assistant.businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA],
            SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS,
        );
        if (!schedulingCode || !orderTsSchema) return [];
        return [this.createCheckAvailabilityLangchainTool(context, schedulingCode, orderTsSchema)];
    }

    public async getLivekitTools(context: ISkilledAgentRunContext): Promise<LivekitTool[]> {
        const schedulingCode = await this.domainService.findSkillFileContent(
            context.tenantId, context.assistant.businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.SCHEDULING_FUNCTION],
            SalesAssistantLockedSkillResource.SCRIPTS_FUNCTION_JS,
        );
        const orderTsSchema = await this.domainService.findSkillFileContent(
            context.tenantId, context.assistant.businessEntityId,
            LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA],
            SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_TS,
        );
        if (!schedulingCode || !orderTsSchema) return [];
        return [this.createCheckAvailabilityLivekitTool(context, schedulingCode, orderTsSchema)];
    }

    private createCheckAvailabilityLangchainTool(
        context: ISkilledAgentRunContext,
        schedulingCode: string,
        orderTsSchema: string,
    ): StructuredTool {
        return tool(
            async ({ orderParameters }: { orderParameters: Record<string, unknown> }) => {
                this.logger.debug('Checking availability for order', { orderParameters });
                return await this.calendarHandler.checkAvailability(context, orderParameters, schedulingCode, orderTsSchema);
            },
            {
                name: SalesSkillTools.CHECK_AVAILABILITY,
                description: 'Check availability for the requested service or appointment.',
                schema: z.object({
                    orderParameters: z.record(z.string(), z.unknown()).describe('Order parameters for availability check'),
                }),
            },
        );
    }

    private createCheckAvailabilityLivekitTool(
        context: ISkilledAgentRunContext,
        schedulingCode: string,
        orderTsSchema: string,
    ): LivekitTool {
        return {
            name: SalesSkillTools.CHECK_AVAILABILITY,
            tool: llm.tool({
                description: 'Check availability for the requested service or appointment.',
                execute: async (_input: unknown, { ctx }: llm.ToolOptions<Record<string, unknown>>): Promise<string> => {
                    const orderInput = (ctx as unknown as ISkilledAgentRunContext).extractedOrderInputForToolUse;
                    const result: CheckAvailabilityResult = await this.calendarHandler.checkAvailability(
                        context, orderInput as Record<string, unknown>, schedulingCode, orderTsSchema,
                    );
                    return JSON.stringify(result);
                },
            }),
        };
    }
}
