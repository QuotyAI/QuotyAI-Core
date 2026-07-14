import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId, UUID } from 'mongodb';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { initChatModel } from 'langchain/chat_models/universal';
import { LangchainObservabilityService } from '../../../../services/observability/langchain-observability.service.js';
import { cleaningServicesStep1Example, italianRestaurantStep1Example, lakesideRetreatStep1Example } from '../executables-examples.js';
import { BusinessEntity } from '../../../../schemas/businesses/business-entities.schema.js';
import type { LangchainObservabilityContextWithoutLangchainRunId } from '../../../../collections/observability.collections.js';
import type { LangchainObservabilityContext } from '../../../../collections/observability.collections.js';
import { LLMAgentId } from '../../../../schemas/enums.schema.js';
import { LangchainInitModelConfigDoc } from '../../../../collections/byok.collections.js';

export interface OfferingsJsonSchemaGenerationRequest {
  factsAboutBusiness: string;
  feedback?: string;
  businessEntity?: BusinessEntity;
}

export interface GeneratedOfferingsJsonSchema {
  code: string;
}

/**
 * Category blueprint from Step 1 (structure-only).
 */
interface CategoryBlueprint {
  name: string;
  type: 'array' | 'object';
  description: string;
  properties: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'array';
    description: string;
  }>;
}

/**
 * Enriched property with full type info, enums, and nested structures.
 */
interface EnrichedProperty {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array';
  description: string;
  enum?: string[];
  itemType?: 'string' | 'number' | 'boolean' | 'object';
  nestedProperties?: EnrichedProperty[];
}

/**
 * Enriched category with full detail from Step 2.
 */
interface EnrichedCategory {
  name: string;
  type: 'array' | 'object';
  description: string;
  properties: EnrichedProperty[];
}

/**
 * AI-powered service for generating production-grade JSON Schema definitions
 * from natural language descriptions of business offerings.
 *  Multi-step pipeline for improved quality:
 */
@injectable()
export class AiOfferingsJsonSchemaGenerationAgentService {
  private readonly logger = getLogger(AiOfferingsJsonSchemaGenerationAgentService.name);

  constructor(
    private readonly langchainObservabilityService: LangchainObservabilityService,
  ) { }

  async generateJsonSchema(request: OfferingsJsonSchemaGenerationRequest, llmConfig: LangchainInitModelConfigDoc, businessEntityId: ObjectId, tenantId: ObjectId, buildId?: ObjectId): Promise<GeneratedOfferingsJsonSchema> {
    this.logger.info(`Generating JSON schema for offerings (multi-step pipeline)`);

    try {
      const llm = await initChatModel(llmConfig.model, {
        ...llmConfig.additionalConfig,
      });

      // Build observability context
      const langchainObservabilityContext: LangchainObservabilityContext = {
        _id: new ObjectId(),
        langchainRunId: new UUID().toString(),
        tenantId,
        businessEntityId,
        llmAgentId: LLMAgentId.AI_OFFERINGS_JSON_SCHEMA_GENERATION,
        llmAgentDescription: 'Offerings Schema Generation',
        assistantBuildId: buildId,
        llmProvider: llmConfig.provider,
        llmModel: llmConfig.model,
        llmBaseUrl: llmConfig.baseUrl,
        llmSelectionStrategy: llmConfig.selectionStrategy,
        llmModelConfigCount: llmConfig.modelConfigs?.length,
        llmModelConfigId: llmConfig._modelConfigId,
        llmOverrideId: llmConfig._llmOverrideId,
      };

      // Step 1: Extract high-level structure — categories, groups, property scaffolding
      this.logger.info('Step 1/3: Extracting schema structure and categories');
      const blueprint = await this.extractSchemaBlueprint(request, llm as unknown as BaseChatModel, langchainObservabilityContext);
      this.logger.info(`  -> Found ${blueprint.categories.length} categories: ${blueprint.categories.map(c => c.name).join(', ')}`);

      // Step 2: For each category, run a focused LLM call to get exact enum values and detailed types
      this.logger.info('Step 2/3: Enriching each category with detailed properties and enums');
      const enrichedCategories = await this.enrichCategories(blueprint, request, llm as unknown as BaseChatModel, langchainObservabilityContext);
      this.logger.info(`  -> Enriched ${enrichedCategories.length} categories`);

      // Step 3: Assemble everything into a clean, validated JSON Schema
      this.logger.info('Step 3/3: Assembling final JSON Schema');
      const schema = this.assembleSchema(blueprint, enrichedCategories);
      const generatedCode = JSON.stringify(schema, null, 2);

      this.logger.info(`Successfully generated JSON schema (${generatedCode.length} characters)`);

      return { code: generatedCode };
    } catch (error) {
      this.logger.error(`Failed to generate JSON schema: ${error instanceof Error ? error.message : String(error)}`, error as Error);
      throw error;
    }
  }

  // ===================== STEP 1: Extract Schema Blueprint =====================

  private async extractSchemaBlueprint(request: OfferingsJsonSchemaGenerationRequest, llm: BaseChatModel, langchainObservabilityContext: LangchainObservabilityContextWithoutLangchainRunId): Promise<{ categories: CategoryBlueprint[] }> {
    const { factsAboutBusiness: inputMessage, feedback, businessEntity } = request;

    const systemPrompt = `You are a Senior Solutions Architect specialized in designing JSON Schemas for business offerings.

Your task is to analyze a natural language business description and produce a STRUCTURAL BLUEPRINT — a high-level scaffold that identifies:
  1. Category definitions (PascalCase names) with their property scaffolding

This STEP IS ONLY about extracting structure — you will NOT include enum values, examples, or detailed types. Those will be extracted in a subsequent step.

Output Format (STRICT — do not deviate):
{
  "categories": [
    {
      "name": "PascalCaseName",       // e.g., "ClassicPizzas", "ResidentialServices"
      "type": "array",                // "array" for lists, "object" for single entities
      "description": "Concise title used as schema description",
      "properties": [
        {
          "name": "camelCasePropName",  // e.g., "planName", "targetProperty"
          "type": "string|number|boolean|array",  // primitive type hint
          "description": "What this field represents"
        }
      ]
    }
  ]
}

Critical Rules:
- Extract ONLY categories and properties EXPLICITLY mentioned or strongly implied in the business description
- Do NOT invent properties, categories, or enum values
- Do NOT include pricing, currency amounts, or financial data as properties
- Do NOT include business policies, rules, or conditions as properties
- Arrays that hold objects should have their inner object properties listed in "properties"
- For arrays that hold primitives (e.g., string lists), the property type should be "array" with a clear description
- Use camelCase for all property names
- Use PascalCase for all definition/category names
- Do NOT use spaces, hyphens, or special characters in keys
- Each property MUST have a description

Here are examples of the expected output format:

Example 1 (Cleaning Services):
${JSON.stringify(cleaningServicesStep1Example, null, 2)}

Example 2 (Italian Restaurant):
${JSON.stringify(italianRestaurantStep1Example, null, 2)}

Example 3 (Lakeside Retreat):
${JSON.stringify(lakesideRetreatStep1Example, null, 2)}`;

    const userMessage = `<facts_about_business>
${inputMessage}
</facts_about_business>
${businessEntity?.primaryIndustry ? `
<business_entity_context>
The structure MUST be tailored to this primary industry: ${businessEntity.primaryIndustry}${businessEntity.secondaryIndustries?.length ? ` and secondary industries: ${businessEntity.secondaryIndustries.join(', ')}` : ''}.
</business_entity_context>` : ''}
${feedback ? `
<improvement_feedback>
${feedback}
</improvement_feedback>` : ''}

Analyze the facts above and return the JSON blueprint structure defined in the system prompt.`;

    const langchainRunId = new UUID().toString();
    const langsmithTracer = this.langchainObservabilityService.createTracer({
      ...langchainObservabilityContext,
      langchainRunId: langchainRunId,
      llmAgentDescription: `Offerings Schema Categories Blueprint`,
    });

    const result = await llm.invoke([
      new SystemMessage(systemPrompt),
      new HumanMessage(userMessage),
    ], { callbacks: [langsmithTracer], runId: langchainRunId.toString() });

    const responseText = this.cleanResponse(result.content as string);
    const parsed: { categories: CategoryBlueprint[] } = JSON.parse(responseText);

    if (!Array.isArray(parsed.categories)) {
      throw new Error('Invalid blueprint structure from Step 1 LLM response');
    }

    return parsed;
  }

  // ===================== STEP 2: Per-Category Enrichment =====================

  private async enrichCategories(
    blueprint: { categories: CategoryBlueprint[] },
    request: OfferingsJsonSchemaGenerationRequest,
    llm: BaseChatModel,
    langchainObservabilityContext: LangchainObservabilityContextWithoutLangchainRunId,
  ): Promise<EnrichedCategory[]> {
    const { factsAboutBusiness: inputMessage, feedback, businessEntity } = request;
    const enriched: EnrichedCategory[] = [];

    for (const category of blueprint.categories) {
      this.logger.info(`  Enriching category: ${category.name}`);

      const systemPrompt = this.buildEnrichmentSystemPrompt();
      const userMessage = this.buildEnrichmentUserMessage(category, inputMessage, businessEntity, feedback);

      const langchainRunId = new UUID().toString();
      const langsmithTracer = this.langchainObservabilityService.createTracer({
        ...langchainObservabilityContext,
        langchainRunId: langchainRunId,
        llmAgentDescription: `Offerings Schema Enrichment: ${category.name}`,
      });
      const result = await llm.invoke([
        new SystemMessage(systemPrompt),
        new HumanMessage(userMessage),
      ], { callbacks: [langsmithTracer], runId: langchainRunId.toString() });

      const responseText = this.cleanResponse(result.content as string);

      try {
        const parsed: EnrichedCategory = JSON.parse(responseText);
        if (parsed.name === category.name && Array.isArray(parsed.properties)) {
          enriched.push(parsed);
        } else {
          this.logger.warn(`  Category ${category.name} parsed with mismatched name, using blueprint data`);
          enriched.push(this.fallbackFromBlueprint(category));
        }
      } catch (parseError) {
        this.logger.warn(`  Failed to enrich category ${category.name}, using blueprint: ${parseError instanceof Error ? parseError.message : String(parseError)}`);
        enriched.push(this.fallbackFromBlueprint(category));
      }
    }

    return enriched;
  }

  private fallbackFromBlueprint(category: CategoryBlueprint): EnrichedCategory {
    return {
      name: category.name,
      type: category.type,
      description: category.description,
      properties: category.properties.map(p => ({
        name: p.name,
        type: p.type,
        description: p.description,
      })),
    };
  }

  private buildEnrichmentSystemPrompt(): string {
    return `You are a data extraction specialist. Your task is to analyze the business description and extract EXACT, DETAILED information for ONE specific category of offerings.

For each property in the category, you must determine:
1. The exact enum values — look for explicitly named options, types, sizes, variants in the description
2. The precise type: "string", "number", "boolean", or "array"
3. For "array" items: the itemType ("string", "number", "boolean", "object") and any nested properties
4. A clear, concise title and description for each property

Output Format (STRICT — do not deviate):
{
  "name": "ExactCategoryName",
  "type": "array|object",
  "description": "Concise title for this category",
  "properties": [
    {
      "name": "camelCasePropertyName",
      "type": "string|number|boolean|array",
      "description": "What this field represents",
      "enum": ["Exact", "Values", "From", "Description"],       // ONLY if values are explicitly listed
      "itemType": "string|number|boolean|object",               // ONLY if type is "array"
      "nestedProperties": [                                      // ONLY if items are objects with sub-fields
        { "name": "...", "type": "...", "description": "...", "enum": [...] }
      ]
    }
  ]
}

Critical Rules:
- Extract ONLY information EXPLICITLY present in the business facts provided
- NEVER invent enum values, properties, or fields not mentioned in the facts
- Do NOT include pricing, currency amounts, or financial data
- Do NOT include business policies, rules, conditions, or requirements (e.g., advance notice, fees)
- If a property could have many possible free-text values, use type "string" WITHOUT an enum
- If a small set of named options is given, list them as exact enum values
- Enum values and keys MUST NOT start with a number
- Use camelCase for property names
- Each property MUST have both title (in description field) and description
- Do NOT add properties that don't appear in the extracted property list from Step 1`;
  }

  private buildEnrichmentUserMessage(
    category: CategoryBlueprint,
    factsAboutBusiness: string,
    businessEntity: BusinessEntity | undefined,
    feedback: string | undefined,
  ): string {
    return `<category_enrichment_task>
CATEGORY: ${category.name}
CATEGORY TYPE: ${category.type}
CATEGORY DESCRIPTION: "${category.description}"

PROPERTIES TO ENRICH:
${category.properties.map(p => `  - ${p.name} (${p.type}): ${p.description}`).join('\n')}

BUSINESS FACTS:
${factsAboutBusiness}
${businessEntity?.primaryIndustry ? `
INDUSTRY CONTEXT:
The extracted values MUST be highly specific and tailored to this primary industry: ${businessEntity.primaryIndustry}${businessEntity.secondaryIndustries?.length ? ` and secondary industries: ${businessEntity.secondaryIndustries.join(', ')}` : ''}.
` : ''}
${feedback ? `
PREVIOUS FEEDBACK:
${feedback}
` : ''}

INSTRUCTIONS:
For each property listed above, search the BUSINESS FACTS and extract:
- enum: Array EXACT string values mentioned in the facts (only if a finite, explicit list is given)
- itemType: If type is "array", what kind of items does it hold?
- nestedProperties: If items are objects, what sub-properties do they have?
- type confirmation: Confirm or refine the type

If a property's enum values are NOT explicitly listed in the facts, do NOT invent any — just omit the "enum" field.
If a property could hold free-form text, keep type as "string" with no enum.
Return ONLY the enriched JSON for this single category — no markdown, no backticks.
</category_enrichment_task>`;
  }

  // ===================== STEP 3: Assemble Final Schema =====================

  private assembleSchema(blueprint: { categories: CategoryBlueprint[] }, enrichedCategories: EnrichedCategory[]): object {
    const $defs: Record<string, object> = {};
    const properties: Record<string, object> = {};

    for (const enriched of enrichedCategories) {
      const def = this.buildDefinition(enriched);

      $defs[enriched.name] = def;

      // Derive camelCase key from PascalCase category name
      const key = enriched.name.charAt(0).toLowerCase() + enriched.name.slice(1);
      const categoryBlueprint = blueprint.categories.find(c => c.name === enriched.name);
      properties[key] = {
        description: categoryBlueprint?.description || enriched.description,
        $ref: `#/$defs/${enriched.name}`,
      };
    }

    return {
      '$schema': 'https://json-schema.org/draft/2020-12/schema#',
      title: 'BusinessOfferings',
      type: 'object',
      properties,
      $defs,
    };
  }

  private buildDefinition(category: EnrichedCategory): object {
    if (category.type === 'array') {
      const itemProps = this.buildItemProperties(category);
      return {
        type: 'array',
        description: category.description,
        title: category.description,
        items: Object.keys(itemProps).length > 0
          ? { type: 'object', properties: itemProps }
          : { type: category.properties[0]?.type || 'string' },
      };
    }

    // Object type
    const props: Record<string, object> = {};
    for (const prop of category.properties) {
      props[prop.name] = this.buildPropertySchema(prop);
    }
    return {
      type: 'object',
      properties: props,
      title: category.description,
    };
  }

  private buildItemProperties(category: EnrichedCategory): Record<string, object> {
    const props: Record<string, object> = {};
    for (const prop of category.properties) {
      props[prop.name] = this.buildPropertySchema(prop);
    }
    return props;
  }

  private buildPropertySchema(prop: EnrichedProperty): object {
    const schema: any = {
      title: this.toTitleCase(prop.name),
      description: prop.description,
    };

    if (prop.enum && prop.enum.length > 0) {
      schema.type = 'string';
      schema.enum = prop.enum;
      return schema;
    }

    if (prop.type === 'array') {
      schema.type = 'array';
      if (prop.nestedProperties && prop.nestedProperties.length > 0) {
        const nestedProps: Record<string, object> = {};
        for (const nested of prop.nestedProperties) {
          nestedProps[nested.name] = this.buildPropertySchema(nested);
        }
        schema.items = {
          type: 'object',
          properties: nestedProps,
        };
      } else {
        schema.items = { type: prop.itemType || 'string' };
      }
      return schema;
    }

    schema.type = prop.type;
    return schema;
  }

  // ===================== Utilities =====================

  private cleanResponse(content: string | undefined | null): string {
    if (!content) return '';
    return content
      .replace(/^```[a-z]*\n/i, '')
      .replace(/\n```$/i, '')
      .trim();
  }

  private toTitleCase(str: string): string {
    return str
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, (first) => first.toUpperCase())
      .trim();
  }
}