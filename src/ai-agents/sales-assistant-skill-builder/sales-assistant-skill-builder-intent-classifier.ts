import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { HumanMessage } from '@langchain/core/messages';
import { createAgent, initChatModel } from 'langchain';
import { SkillBuilderIntentMode, SalesAssistantSkillBuilderIntentClassificationSchema, type SalesAssistantSkillBuilderIntentClassification } from '../../schemas/enums.schema.js';
import type { LangchainInitModelConfigDoc } from '../../collections/byok.collections.js';

const logger = getLogger(['skill-builder-intent-classifier']);

const INTENT_CLASSIFIER_SYSTEM_PROMPT = `You are an intent classifier for a sales assistant skill builder. Classify the user's message.

Return a JSON object with:
- mode: "query" if the user is asking a question, "update" if they want to change something
- pattern: if mode is "update", which known pattern matches: "add-offering", "remove-offering", "update-price", "add-user-skill", or null if no pattern matches
- confidence: 0.0 to 1.0

Known patterns:
- "add-offering": adding a new service/product to the catalog
- "remove-offering": removing a service/product from the catalog
- "update-price": changing prices or pricing rules
- "add-user-skill": creating a new FAQ, loyalty program, or custom skill`;

@injectable()
export class SalesAssistantSkillBuilderIntentClassifier {
  async classify(
    llmConfig: LangchainInitModelConfigDoc,
    message: string,
  ): Promise<SalesAssistantSkillBuilderIntentClassification> {
    const messagePreview = message.length > 200 ? `${message.substring(0, 200)}...` : message;
    logger.info('[intent-classify] classifying', { model: llmConfig.model, provider: llmConfig.provider, messagePreview });

    try {
      const model = await initChatModel(llmConfig.model, {
        ...llmConfig.additionalConfig,
        modelProvider: llmConfig.provider,
        temperature: 0,
      });

      const agent = createAgent({
        model,
        tools: [],
        systemPrompt: INTENT_CLASSIFIER_SYSTEM_PROMPT,
        responseFormat: SalesAssistantSkillBuilderIntentClassificationSchema,
      });

      const result = await agent.invoke({
        messages: [new HumanMessage(message)],
      });

      const classification = result.structuredResponse;
      logger.info('[intent-classify] result', { mode: classification.mode, pattern: classification.pattern, confidence: classification.confidence });

      if (classification.confidence < 0.5) {
        logger.warn('[intent-classify] low confidence', { confidence: classification.confidence, mode: classification.mode, pattern: classification.pattern, messagePreview });
      }

      return classification;
    } catch (err) {
      logger.error('[intent-classify] failed, falling back to query mode', {
        model: llmConfig.model,
        provider: llmConfig.provider,
        messagePreview,
        error: err instanceof Error ? { name: err.name, message: err.message } : err,
      });
      return { mode: SkillBuilderIntentMode.QUERY, pattern: null, confidence: 0.5 };
    }
  }
}
