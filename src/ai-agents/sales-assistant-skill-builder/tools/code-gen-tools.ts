import { tool } from 'langchain';
import { z } from 'zod';
import { getLogger } from '@logtape/logtape';
import type { ObjectId } from 'mongodb';
import type { LangchainInitModelConfigDoc } from '../../../collections/byok.collections.js';
import type { BusinessEntityDoc } from '../../../collections/businesses.collections.js';
import type { CodeGenerationServices } from '../types.js';

const logger = getLogger(['skill-builder-deep-agent']);

export function buildCodeGenerationTools(
  services: CodeGenerationServices,
  llmConfig: LangchainInitModelConfigDoc,
  businessEntityId: ObjectId,
  tenantId: ObjectId,
  businessEntity: BusinessEntityDoc,
) {
  const generateOfferingsSchema = z.object({ factsAboutBusiness: z.string() });
  const generateOfferingsSchemaTool = tool(
    async ({ factsAboutBusiness }: z.infer<typeof generateOfferingsSchema>) => {
      logger.info('generate_offerings_schema');
      const result = await services.offeringsSchema.generateJsonSchema({ factsAboutBusiness, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_offerings_schema',
      description: 'Generate offerings JSON schema from business facts.',
      schema: generateOfferingsSchema,
    },
  );

  const generateOrderSchemaZod = z.object({ factsAboutBusiness: z.string(), offeringsJsonSchema: z.string().optional() });
  const generateOrderSchemaTool = tool(
    async ({ factsAboutBusiness, offeringsJsonSchema }: z.infer<typeof generateOrderSchemaZod>) => {
      logger.info('generate_order_schema');
      const result = await services.orderSchema.generateJsonSchema({ factsAboutBusiness, offeringsJsonSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_order_schema',
      description: 'Generate order JSON schema from business facts and offerings schema.',
      schema: generateOrderSchemaZod,
    },
  );

  const generatePricingFormulaSchema = z.object({ factsAboutBusiness: z.string(), offeringsTsSchema: z.string(), orderTsSchema: z.string() });
  const generatePricingFormulaTool = tool(
    async ({ factsAboutBusiness, offeringsTsSchema, orderTsSchema }: z.infer<typeof generatePricingFormulaSchema>) => {
      logger.info('generate_pricing_formula');
      const result = await services.pricingFormula.generatePricingFormula({ factsAboutBusiness, offeringsTsSchema, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_pricing_formula',
      description: 'Generate pricing calculation function (quoteOrder) from pricing rules.',
      schema: generatePricingFormulaSchema,
    },
  );

  const generateSchedulingFunctionSchema = z.object({ factsAboutBusiness: z.string(), offeringsTsSchema: z.string(), orderTsSchema: z.string() });
  const generateSchedulingFunctionTool = tool(
    async ({ factsAboutBusiness, offeringsTsSchema, orderTsSchema }: z.infer<typeof generateSchedulingFunctionSchema>) => {
      logger.info('generate_scheduling_function');
      const result = await services.schedulingFunction.generateTransformationFunction({ factsAboutBusiness, offeringsTsSchema, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_scheduling_function',
      description: 'Generate scheduling/availability checking function.',
      schema: generateSchedulingFunctionSchema,
    },
  );

  const generateValidationFunctionSchema = z.object({ factsAboutBusiness: z.string(), offeringsTsSchema: z.string(), orderTsSchema: z.string() });
  const generateValidationFunctionTool = tool(
    async ({ factsAboutBusiness, offeringsTsSchema, orderTsSchema }: z.infer<typeof generateValidationFunctionSchema>) => {
      logger.info('generate_validation_function');
      const result = await services.validationFunction.generateValidationFunction({ factsAboutBusiness, offeringsTsSchema, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_validation_function',
      description: 'Generate order validation function.',
      schema: generateValidationFunctionSchema,
    },
  );

  const generateRouterFunctionSchema = z.object({ content: z.string(), instructionId: z.string(), routeActions: z.array(z.any()), factsAboutBusiness: z.string(), orderTsSchema: z.string() });
  const generateRouterFunctionTool = tool(
    async ({ content, instructionId, routeActions, factsAboutBusiness, orderTsSchema }: z.infer<typeof generateRouterFunctionSchema>) => {
      logger.info('generate_router_function');
      const result = await services.routerFunction.generateRouterFunction({ content, instructionId, routeActions, factsAboutBusiness, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_router_function',
      description: 'Generate deterministic router function.',
      schema: generateRouterFunctionSchema,
    },
  );

  const generateCallbackFunctionSchema = z.object({ instructionContent: z.string(), factsAboutBusiness: z.string(), orderTsSchema: z.string() });
  const generateCallbackFunctionTool = tool(
    async ({ instructionContent, factsAboutBusiness, orderTsSchema }: z.infer<typeof generateCallbackFunctionSchema>) => {
      logger.info('generate_callback_function');
      const result = await services.callbackFunction.generateCallback({ instructionContent, factsAboutBusiness, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_callback_function',
      description: 'Generate deterministic callback function.',
      schema: generateCallbackFunctionSchema,
    },
  );

  const generateConditionFunctionSchema = z.object({ instructionContent: z.string(), orderTsSchema: z.string() });
  const generateConditionFunctionTool = tool(
    async ({ instructionContent, orderTsSchema }: z.infer<typeof generateConditionFunctionSchema>) => {
      logger.info('generate_condition_function');
      const result = await services.conditionFunction.generateCondition({ instructionContent, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return result.code;
    },
    {
      name: 'generate_condition_function',
      description: 'Generate shouldInclude condition function.',
      schema: generateConditionFunctionSchema,
    },
  );

  const generateInstructionToolSchema = z.object({ instructionContent: z.string(), factsAboutBusiness: z.string(), orderTsSchema: z.string() });
  const generateInstructionToolFunction = tool(
    async ({ instructionContent, factsAboutBusiness, orderTsSchema }: z.infer<typeof generateInstructionToolSchema>) => {
      logger.info('generate_instruction_tool');
      const result = await services.instructionTool.generateTool({ instructionContent, factsAboutBusiness, orderTsSchema, businessEntity }, llmConfig, businessEntityId, tenantId);
      return JSON.stringify({ code: result.code, jsonSchema: result.jsonSchema, name: result.name, description: result.description });
    },
    {
      name: 'generate_instruction_tool',
      description: 'Generate custom tool function + JSON schema.',
      schema: generateInstructionToolSchema,
    },
  );

  return [
    generateOfferingsSchemaTool, generateOrderSchemaTool, generatePricingFormulaTool,
    generateSchedulingFunctionTool, generateValidationFunctionTool, generateRouterFunctionTool,
    generateCallbackFunctionTool, generateConditionFunctionTool, generateInstructionToolFunction,
  ];
}
