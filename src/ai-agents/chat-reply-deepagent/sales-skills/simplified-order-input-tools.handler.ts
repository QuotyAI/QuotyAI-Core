import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { ISkilledAgentRunContext } from './sales-skill-channel-contexts.interfaces.js';
import { AiOrderInputExtractionFromDialogAgentService } from '../ai-agents-in-tools/ai-order-input-extraction-from-dialog.agent.js';
import { SalesAssistantSkillsService } from '../../../services/assistants/sales-assistant-skills.service.js';
import { LOCKED_SKILL_NAMES, SkillNodeLoader, SalesAssistantLockedSkillResource } from '../../../schemas/enums.schema.js';
import { StructuredTool, tool } from 'langchain';
import { llm } from '@livekit/agents';

export interface LivekitTool {
    name: string;
    tool: llm.Tool;
}

@injectable()
export class SimplifiedOrderInputToolsHandler {
    private readonly logger = getLogger(SimplifiedOrderInputToolsHandler.name);

    private static readonly ORDER_SKILL_NAME = LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA];

    constructor(
        private readonly orderExtractionService: AiOrderInputExtractionFromDialogAgentService,
        private readonly domainService: SalesAssistantSkillsService,
    ) { }

    /**
     * Handles order input extraction with validation
     */
    async extractOrderInput(context: ISkilledAgentRunContext, useCache: boolean): Promise<any> {
        if (!context.extractedOrderInputForToolUse || !useCache) {
            const orderJsonSchema = await this.getOrderJsonSchemaFromSkill(
                context.tenantId,
                context.assistant.businessEntityId,
            );
            if (orderJsonSchema) {
                context.extractedOrderInputForToolUse = await this.orderExtractionService.extractOrderInputForAiAgentTools(
                    context,
                    context.toolsLlmConfig,
                    orderJsonSchema,
                );
            }
        }
        this.logger.debug('OrderInput for this tool call is');
        return context.extractedOrderInputForToolUse;
    }

    private async getOrderJsonSchemaFromSkill(tenantId: ObjectId, businessEntityId: ObjectId): Promise<string | undefined> {
        return this.domainService.findSkillFileContent(
            tenantId,
            businessEntityId,
            SimplifiedOrderInputToolsHandler.ORDER_SKILL_NAME,
            SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON,
        );
    }

    /**
     * Creates a tool with standardized error handling and logging
     */
    createLangchainToolWithOrderInput(
        context: ISkilledAgentRunContext,
        name: string,
        description: string,
        executeFn: (context: ISkilledAgentRunContext, orderInput?: any) => Promise<any>
    ): StructuredTool {
        return tool(
            async () => {
                try {
                    this.logger.debug(`Invoking ${name} tool`, { tenantId: context.tenantId });

                    const orderInput = await this.extractOrderInput(context, true);
                    const result = await executeFn(context, orderInput);
                    this.logger.debug(`Completed ${name} tool successfully`, { result });
                    return result;
                } catch (error) {
                    this.logger.debug(`Failed ${name} tool`, {
                        tenantId: context.tenantId,
                        error: error instanceof Error ? error.message : String(error)
                    });
                    return { error: `Failed to execute ${name}: ${error instanceof Error ? error.message : String(error)}` };
                }
            },
            {
                name,
                description,
                schema: {}
            }
        );
    }

    createLivekitToolWithOrderInput(
        context: ISkilledAgentRunContext,
        name: string,
        description: string,
        executeFn: (context: ISkilledAgentRunContext, orderInput?: any) => Promise<any>
    ): LivekitTool {
        return {
            name: name,
            tool: llm.tool({
                description: description,
                execute: async (_input: any, { ctx }: llm.ToolOptions<ISkilledAgentRunContext>): Promise<string> => {
                    try {
                        this.logger.debug(`Invoking ${name} tool`, { tenantId: context.tenantId });

                        const orderInput = await this.extractOrderInput(context, true);
                        const result = await executeFn(context, orderInput);
                        this.logger.debug(`Completed ${name} tool successfully`, { result });
                        return typeof result === 'string' ? result : JSON.stringify(result);
                    } catch (error) {
                        this.logger.debug(`Failed ${name} tool`, {
                            tenantId: context.tenantId,
                            error: error instanceof Error ? error.message : String(error)
                        });
                        return JSON.stringify({ error: `Failed to execute ${name}: ${error instanceof Error ? error.message : String(error)}` });
                    }
                }
            })
        }
    }
}
