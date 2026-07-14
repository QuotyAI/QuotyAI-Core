import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { AiOrderInputExtractionFromDialogAgentService } from '../../../ai-agents/chat-reply-deepagent/ai-agents-in-tools/ai-order-input-extraction-from-dialog.agent.js';
import { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';
import { SalesAssistantConversationStateDoc } from '../../../collections/assistants.collections.js';
import { SalesAssistantPipelineRunRecorderService } from '../../observability/sales-assistant-pipeline-run-recorder.service.js';
import { SalesAssistantConversationStateService } from '../sales-assistant-conversation-state.service.js';
import { SalesAssistantSkillsService } from '../../../services/assistants/sales-assistant-skills.service.js';
import { ISkilledAgentRunContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import { SalesBusinessAssistant } from '../../../schemas/assistants/sales-assistants.schema.js';
import { UnifiedConversationId } from '../../../schemas/common.schema.js';
import { LOCKED_SKILL_NAMES, SkillNodeLoader, SalesAssistantLockedSkillResource } from '../../../schemas/enums.schema.js';

interface OrderExtractionParams {
  skilledAgentRunContext: ISkilledAgentRunContext;
  assistant: SalesBusinessAssistant;
  conversationId: UnifiedConversationId;
  tenantId: ObjectId;
  assistantPipelineRunId: ObjectId;
  llmConfig: LangchainInitModelConfigDoc;
}

/**
 * Handles Phase 1 of the chatbot pipeline:
 * Extracts structured order parameters from the conversation history via LLM.
 * Runs only if the assistant has an order JSON schema configured.
 * Fails gracefully — errors are logged but don't block the pipeline.
 */
@injectable()
export class OrderExtractionPhaseService {
  private readonly logger = getLogger(OrderExtractionPhaseService.name);

  private static readonly ORDER_SKILL_NAME = LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA];

  constructor(
    private readonly orderExtractionAgent: AiOrderInputExtractionFromDialogAgentService,
    private readonly runRecorder: SalesAssistantPipelineRunRecorderService,
    private readonly conversationStateService: SalesAssistantConversationStateService,
    private readonly domainService: SalesAssistantSkillsService,
  ) { }

  async extract(params: OrderExtractionParams): Promise<void> {
    const { skilledAgentRunContext, assistant, conversationId, tenantId, assistantPipelineRunId, llmConfig } = params;
    let extractionOutput: Record<string, unknown> = {};
    let hasOrderSchema = false;

    try {
      const orderJsonSchema = await this.getOrderJsonSchemaFromSkill(tenantId, assistant.businessEntityId);

      if (orderJsonSchema) {
        hasOrderSchema = true;
        const extractedInput = await this.orderExtractionAgent.extractOrderInputForAiAgentTools(
          skilledAgentRunContext,
          llmConfig,
          orderJsonSchema,
        );

        if (extractedInput && typeof extractedInput === 'object') {
          extractionOutput = extractedInput as Record<string, unknown>;

          if (skilledAgentRunContext.conversationState) {
            skilledAgentRunContext.conversationState.latestCustomerOrderInputParameters = extractionOutput;
          } else {
            skilledAgentRunContext.conversationState = { latestCustomerOrderInputParameters: extractionOutput } as unknown as SalesAssistantConversationStateDoc;
          }

          await this.conversationStateService.updateLatestCustomerOrderInputParameters(
            tenantId, conversationId, extractionOutput,
          );
        }

      } else {
        this.logger.debug('No order JSON schema configured — skipping order extraction phase');
      }
    } catch (error) {
      const extractionError = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Order extraction phase failed — continuing with empty order input: ${extractionError}`);
    }

    await this.runRecorder.recordOrderExtraction(
      assistantPipelineRunId,
      { hasOrderSchema },
      extractionOutput,
    );
  }

  private async getOrderJsonSchemaFromSkill(tenantId: ObjectId, businessEntityId: ObjectId): Promise<string | undefined> {
    return this.domainService.findSkillFileContent(
      tenantId,
      businessEntityId,
      OrderExtractionPhaseService.ORDER_SKILL_NAME,
      SalesAssistantLockedSkillResource.SCHEMA_SCHEMA_JSON,
    );
  }
}
