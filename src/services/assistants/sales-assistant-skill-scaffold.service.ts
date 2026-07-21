import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import type { ObjectId } from 'mongodb';
import { SkillNodeLoader, LOCKED_SKILL_NAMES, Industry, BusinessCodeBaseGenerationState, BusinessCodeBaseEnvironmentName, BusinessCodeBaseEnvironmentEventAction } from '../../schemas/enums.schema.js';
import { BusinessCodeBaseStorageService } from '../../storage/codebase/business-code-base-ide.service.js';

const logger = getLogger(['services', 'skills', 'sales-assistant-skill-scaffold.service']);

export interface SalesAssistantSkillScaffoldConfig {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  industry: Industry;
  secondaryIndustries?: Industry[];
  languageCode: string;
}

interface SalesAssistantSkillTemplate {
  name: string;
  lockedBy?: SkillNodeLoader;
  files: Array<{
    filePath: string;
    content: string;
    mimeType: string;
  }>;
}

function salesAssistantRouterSkillTemplate(name: string, description: string, menuContent: string): SalesAssistantSkillTemplate {
  return {
    name,
    lockedBy: SkillNodeLoader.ROUTER,
    files: [
      {
        filePath: '/skill.md',
        content: `---\nname: ${name}\nlocked_by: router\ndescription: ${description}\n---\n\n# ${name} Router\n\n${description}.`,
        mimeType: 'text/markdown',
      },
      {
        filePath: '/reference.md',
        content: `# ${name.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}\n\n${menuContent}`,
        mimeType: 'text/markdown',
      },
      {
        filePath: '/config/routeActions.json',
        content: JSON.stringify([{ type: 'send_message', message: `Here is our ${name.replace(/-/g, ' ')}:` }], null, 2),
        mimeType: 'application/json',
      },
    ],
  };
}

const SALES_ASSISTANT_LOCKED_SKILL_TEMPLATES: SalesAssistantSkillTemplate[] = [
  {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.SYSTEM_PROMPT],
    lockedBy: SkillNodeLoader.SYSTEM_PROMPT,
    files: [
      { filePath: '/skill.md', content: '---\nname: system-prompt\nlocked_by: system_prompt\ndescription: System prompt and persona for the sales assistant\n---\n\n# System Prompt\n\nYou are a helpful sales assistant.', mimeType: 'text/markdown' },
      { filePath: '/reference.md', content: '# Business Persona\n\n_TODO: Describe your business, its values, and how the assistant should present itself._', mimeType: 'text/markdown' },
    ],
  },
  {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.OFFERINGS_SCHEMA],
    lockedBy: SkillNodeLoader.OFFERINGS_SCHEMA,
    files: [
      { filePath: '/skill.md', content: '---\nname: offerings\nlocked_by: offerings_schema\ndescription: Products and services catalog schema\n---\n\n# Offerings Schema\n\nDefines the structure of products and services offered by the business.', mimeType: 'text/markdown' },
      { filePath: '/reference.md', content: '# Products & Services\n\n_TODO: List your products and services with descriptions, categories, and any variant information._', mimeType: 'text/markdown' },
    ],
  },
  {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_SCHEMA],
    lockedBy: SkillNodeLoader.ORDER_SCHEMA,
    files: [
      { filePath: '/skill.md', content: '---\nname: order-schema\nlocked_by: order_schema\ndescription: Order input structure definition\n---\n\n# Order Schema\n\nDefines the structure of customer orders.', mimeType: 'text/markdown' },
      { filePath: '/reference.md', content: '# Order Parameters\n\n_TODO: Describe what information customers provide when placing an order (items, quantities, preferences, etc.)._', mimeType: 'text/markdown' },
    ],
  },
  {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.PRICING_FORMULA],
    lockedBy: SkillNodeLoader.PRICING_FORMULA,
    files: [
      { filePath: '/skill.md', content: '---\nname: pricing-rules\nlocked_by: pricing_formula\ndescription: Price calculation rules and logic\n---\n\n# Pricing Rules\n\nDefines how prices are calculated for orders.', mimeType: 'text/markdown' },
      { filePath: '/reference.md', content: '# Pricing Rules\n\n_TODO: Describe your pricing strategy, base prices, discounts, surcharges, taxes, and any special pricing rules._', mimeType: 'text/markdown' },
    ],
  },
  {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.SCHEDULING_FUNCTION],
    lockedBy: SkillNodeLoader.SCHEDULING_FUNCTION,
    files: [
      { filePath: '/skill.md', content: '---\nname: scheduling\nlocked_by: scheduling_function\ndescription: Availability checking and scheduling logic\n---\n\n# Scheduling\n\nDefines how availability is checked and appointments are scheduled.', mimeType: 'text/markdown' },
      { filePath: '/reference.md', content: '# Scheduling Rules\n\n_TODO: Describe your availability rules, booking windows, time slots, capacity limits, and scheduling constraints._', mimeType: 'text/markdown' },
    ],
  },
  {
    name: LOCKED_SKILL_NAMES[SkillNodeLoader.ORDER_VALIDATION_FUNCTION],
    lockedBy: SkillNodeLoader.ORDER_VALIDATION_FUNCTION,
    files: [
      { filePath: '/skill.md', content: '---\nname: validation\nlocked_by: order_validation_function\ndescription: Order validation rules and constraints\n---\n\n# Validation\n\nDefines how orders are validated before processing.', mimeType: 'text/markdown' },
      { filePath: '/reference.md', content: '# Validation Rules\n\n_TODO: Describe your order validation rules (minimum order amounts, required fields, business rules, etc.)._', mimeType: 'text/markdown' },
    ],
  },
];

const SALES_ASSISTANT_INDUSTRY_ROUTER_SKILLS: Partial<Record<Industry, SalesAssistantSkillTemplate[]>> = {
  [Industry.RESTAURANTS]: [salesAssistantRouterSkillTemplate('menu', 'Send menu when customer asks about food, drinks, or menu items', '_TODO: List your menu items with descriptions and prices._')],
  [Industry.CAFES]: [salesAssistantRouterSkillTemplate('menu', 'Send menu when customer asks about drinks, food, or menu items', '_TODO: List your cafe items with descriptions and prices._')],
  [Industry.HOTELS]: [salesAssistantRouterSkillTemplate('room-types', 'Send room types when customer asks about accommodation', '_TODO: List your room types with descriptions, capacities, and prices._')],
  [Industry.HOMESTAY]: [salesAssistantRouterSkillTemplate('room-types', 'Send room types when customer asks about accommodation', '_TODO: List your room types with descriptions, capacities, and prices._')],
  [Industry.CAR_REPAIR]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about repairs', '_TODO: List your repair services with descriptions and prices._')],
  [Industry.HAIR_SALONS]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about treatments', '_TODO: List your hair services with descriptions and prices._')],
  [Industry.REAL_ESTATE]: [salesAssistantRouterSkillTemplate('listings', 'Send listings when customer asks about properties', '_TODO: List your available properties with descriptions, prices, and features._')],
  [Industry.LEGAL_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about legal services', '_TODO: List your legal services with descriptions and pricing._')],
  [Industry.FINANCIAL_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about financial services', '_TODO: List your financial services with descriptions and pricing._')],
  [Industry.IT_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about IT services', '_TODO: List your IT services with descriptions and pricing._')],
  [Industry.CLEANING_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about cleaning', '_TODO: List your cleaning services with descriptions and pricing._')],
  [Industry.LAUNDRY_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about laundry', '_TODO: List your laundry services with descriptions and pricing._')],
  [Industry.LANDSCAPING]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about landscaping', '_TODO: List your landscaping services with descriptions and pricing._')],
  [Industry.PLUMBING]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about plumbing', '_TODO: List your plumbing services with descriptions and pricing._')],
  [Industry.ELECTRICAL_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about electrical', '_TODO: List your electrical services with descriptions and pricing._')],
  [Industry.PET_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about pet services', '_TODO: List your pet services with descriptions and pricing._')],
  [Industry.TUTORING_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about tutoring', '_TODO: List your tutoring services with descriptions and pricing._')],
  [Industry.PHOTOGRAPHY]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about photography', '_TODO: List your photography services with descriptions and pricing._')],
  [Industry.EVENT_PLANNING]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about event planning', '_TODO: List your event planning services with descriptions and pricing._')],
  [Industry.MARKETING_ADVERTISING]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about marketing', '_TODO: List your marketing services with descriptions and pricing._')],
  [Industry.HEALTH_CLINICS]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about health services', '_TODO: List your health services with descriptions and pricing._')],
  [Industry.DENTAL_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about dental services', '_TODO: List your dental services with descriptions and pricing._')],
  [Industry.SPA_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about spa services', '_TODO: List your spa services with descriptions and pricing._')],
  [Industry.BEAUTY_SALONS]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about beauty services', '_TODO: List your beauty services with descriptions and pricing._')],
  [Industry.FITNESS_GYMS]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about fitness', '_TODO: List your fitness services with descriptions and pricing._')],
  [Industry.MASSAGE_THERAPY]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about massage', '_TODO: List your massage services with descriptions and pricing._')],
  [Industry.COSMETIC_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about cosmetic services', '_TODO: List your cosmetic services with descriptions and pricing._')],
  [Industry.CONSTRUCTION]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about construction', '_TODO: List your construction services with descriptions and pricing._')],
  [Industry.RETAIL]: [salesAssistantRouterSkillTemplate('catalog', 'Send catalog when customer asks about products', '_TODO: List your products with descriptions and prices._')],
  [Industry.FOOD_DELIVERY]: [salesAssistantRouterSkillTemplate('menu', 'Send menu when customer asks about food', '_TODO: List your food items with descriptions and prices._')],
  [Industry.CATERING]: [salesAssistantRouterSkillTemplate('packages', 'Send packages when customer asks about catering', '_TODO: List your catering packages with descriptions and pricing._')],
  [Industry.BAKERY]: [salesAssistantRouterSkillTemplate('menu', 'Send menu when customer asks about baked goods', '_TODO: List your baked goods with descriptions and prices._')],
  [Industry.GROCERY_STORES]: [salesAssistantRouterSkillTemplate('catalog', 'Send catalog when customer asks about products', '_TODO: List your products with descriptions and prices._')],
  [Industry.E_COMMERCE]: [salesAssistantRouterSkillTemplate('catalog', 'Send catalog when customer asks about products', '_TODO: List your products with descriptions and prices._')],
  [Industry.EDUCATION]: [salesAssistantRouterSkillTemplate('courses', 'Send courses when customer asks about courses', '_TODO: List your courses with descriptions and pricing._')],
  [Industry.VETERINARY_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about veterinary', '_TODO: List your veterinary services with descriptions and pricing._')],
  [Industry.HOME_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about home services', '_TODO: List your home services with descriptions and pricing._')],
  [Industry.SECURITY_SERVICES]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about security', '_TODO: List your security services with descriptions and pricing._')],
  [Industry.WASTE_MANAGEMENT]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about waste management', '_TODO: List your waste management services with descriptions and pricing._')],
  [Industry.TELECOMMUNICATIONS]: [salesAssistantRouterSkillTemplate('plans', 'Send plans when customer asks about telecom options', '_TODO: List your telecom plans with descriptions and pricing._')],
  [Industry.INSURANCE]: [salesAssistantRouterSkillTemplate('plans', 'Send plans when customer asks about insurance options', '_TODO: List your insurance plans with descriptions and pricing._')],
  [Industry.CONSULTING]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about consulting', '_TODO: List your consulting services with descriptions and pricing._')],
  [Industry.ENTERTAINMENT]: [salesAssistantRouterSkillTemplate('services', 'Send services when customer asks about entertainment', '_TODO: List your entertainment services with descriptions and pricing._')],
  [Industry.TRAVEL_AGENCIES]: [salesAssistantRouterSkillTemplate('packages', 'Send packages when customer asks about travel', '_TODO: List your travel packages with descriptions and pricing._')],
};

@injectable()
export class SkillScaffoldService {
  constructor(private codeBaseStorage: BusinessCodeBaseStorageService) {}

  async scaffoldStarterSkills(config: SalesAssistantSkillScaffoldConfig): Promise<void> {
    logger.info('Scaffolding starter skills for industry={industry}', { industry: config.industry });

    const head = await this.codeBaseStorage.ensureSeeded(config.tenantId, config.businessEntityId);
    const nextGenId = head.environments[BusinessCodeBaseEnvironmentName.NEXT].currentGenerationId;

    const stagingAreaId = await this.codeBaseStorage.openStagingArea(
      config.tenantId,
      config.businessEntityId,
      `scaffold-${config.businessEntityId.toString()}`,
      'Initial skill scaffold',
      config.businessEntityId,
      BusinessCodeBaseEnvironmentName.NEXT,
      nextGenId,
    );

    const allTemplates: SalesAssistantSkillTemplate[] = [...SALES_ASSISTANT_LOCKED_SKILL_TEMPLATES];

    const industrySkills = SALES_ASSISTANT_INDUSTRY_ROUTER_SKILLS[config.industry] ?? [];
    allTemplates.push(...industrySkills);

    if (config.secondaryIndustries) {
      for (const secondary of config.secondaryIndustries) {
        const secondarySkills = SALES_ASSISTANT_INDUSTRY_ROUTER_SKILLS[secondary] ?? [];
        for (const template of secondarySkills) {
          if (!allTemplates.some((t) => t.name === template.name)) {
            allTemplates.push(template);
          }
        }
      }
    }

    let fileCount = 0;
    for (const template of allTemplates) {
      for (const file of template.files) {
        const key = `/sales-assistant/skills/${template.name}${file.filePath}`;
        await this.codeBaseStorage.putVersionToStaging(stagingAreaId, key, file.content, file.mimeType);
        fileCount++;
      }
    }
    logger.info('Added {fileCount} files to staging area', { fileCount });

    const generation = await this.codeBaseStorage.sealStagingAreaIntoGeneration(
      stagingAreaId,
      'Initial skill scaffold',
      'system',
      { passed: true, errors: [] },
    );
    logger.info('Sealed staging into generation genId={genId}, files count={count}', {
      genId: generation._id.toHexString(),
      count: generation.files.length,
    });

    await this.codeBaseStorage.updateGenerationState(
      generation._id,
      BusinessCodeBaseGenerationState.APPROVED,
      { approvedAt: new Date() },
    );

    const nextSwapped = await this.codeBaseStorage.swapGenerationPointer(
      config.tenantId,
      config.businessEntityId,
      BusinessCodeBaseEnvironmentName.NEXT,
      nextGenId,
      generation._id,
    );

    if (!nextSwapped) {
      throw new Error(`Failed to swap NEXT pointer from ${nextGenId} to ${generation._id}`);
    }
    logger.info('Swapped NEXT pointer from {from} to {to}', { from: nextGenId.toHexString(), to: generation._id.toHexString() });

    const freshHead = await this.codeBaseStorage.getCodeBaseHead(config.tenantId, config.businessEntityId);
    if (!freshHead) {
      throw new Error('Code base head disappeared during scaffolding');
    }

    const liveGenId = freshHead.environments[BusinessCodeBaseEnvironmentName.LIVE].currentGenerationId;
    const liveSwapped = await this.codeBaseStorage.swapGenerationPointer(
      config.tenantId,
      config.businessEntityId,
      BusinessCodeBaseEnvironmentName.LIVE,
      liveGenId,
      generation._id,
    );

    if (!liveSwapped) {
      throw new Error(`Failed to swap LIVE pointer from ${liveGenId} to ${generation._id}`);
    }
    logger.info('Swapped LIVE pointer from {from} to {to}', { from: liveGenId.toHexString(), to: generation._id.toHexString() });

    await this.codeBaseStorage.recordEvent(
      config.tenantId,
      config.businessEntityId,
      BusinessCodeBaseEnvironmentName.LIVE,
      BusinessCodeBaseEnvironmentEventAction.SEED,
      liveGenId,
      generation._id,
      generation._id,
      'system',
      'Initial scaffold',
    );

    logger.info('Finished scaffolding starter skills into code base');
  }
}
