export interface OfferingExample {
  factsAboutBusiness: string;
  offeringsJsonSchema: object;
  offeringsTsTypes: string;
  orderJsonSchema: object;
  orderTsSchema?: string;
  pricingFormula?: string;
  validationFunction?: string;
  schedulingTransformationFunction?: string;
}

/**
 * Structure produced by Step 1 (blueprint extraction).
 * This is what the improved Step 1 LLM prompt returns.
 */
interface SchemaBlueprintExample {
  categories: Array<{
    name: string;
    type: 'array' | 'object';
    description: string;
    properties: Array<{
      name: string;
      type: string;
      description: string;
    }>;
  }>;
}

/**
 * Structure produced by Step 2 (enrichment per category).
 * This is what the improved Step 2 LLM prompt returns.
 */
interface EnrichedCategoryExample {
  name: string;
  type: 'array' | 'object';
  description: string;
  properties: Array<{
    name: string;
    type: string;
    description: string;
    enum?: string[];
    itemType?: string;
    nestedProperties?: Array<{
      name: string;
      type: string;
      description: string;
      enum?: string[];
    }>;
  }>;
}

// ===================== Cleaning Services Examples =====================

export const cleaningServicesStep1Example: SchemaBlueprintExample = {
  categories: [
    {
      name: 'ResidentialServices',
      type: 'array',
      description: 'Home cleaning subscriptions',
      properties: [
        { name: 'planName', type: 'string', description: 'Recurring residential cleaning tier' },
        { name: 'targetProperty', type: 'string', description: 'Type of home served' },
        { name: 'inclusions', type: 'array', description: 'Tasks covered by the plan' },
      ],
    },
    {
      name: 'CommercialServices',
      type: 'array',
      description: 'Office and retail cleaning solutions',
      properties: [
        { name: 'serviceName', type: 'string', description: 'Business cleaning solution' },
        { name: 'targetFacility', type: 'string', description: 'Type of commercial space' },
      ],
    },
    {
      name: 'ProductSales',
      type: 'array',
      description: 'Cleaning supplies for purchase',
      properties: [
        { name: 'productName', type: 'string', description: 'Eco-friendly cleaning product' },
        { name: 'category', type: 'string', description: 'Type of product' },
      ],
    },
    {
      name: 'SpecializedServices',
      type: 'array',
      description: 'Ad-hoc cleaning requests',
      properties: [
        { name: 'serviceName', type: 'string', description: 'One-time intensive service' },
      ],
    },
  ],
};

export const cleaningServicesEnrichmentExamples: EnrichedCategoryExample[] = [
  {
    name: 'ResidentialServices',
    type: 'array',
    description: 'Home cleaning subscriptions',
    properties: [
      {
        name: 'planName',
        type: 'string',
        description: 'Recurring residential cleaning tier',
        enum: ['The Weekly Shine', 'The Deep Polish'],
      },
      {
        name: 'targetProperty',
        type: 'string',
        description: 'Type of home served',
        enum: ['House', 'Apartment'],
      },
      {
        name: 'inclusions',
        type: 'array',
        description: 'Tasks covered by the plan',
        itemType: 'string',
        enum: ['Basic Upkeep', 'Appliances', 'Windows'],
      },
    ],
  },
  {
    name: 'CommercialServices',
    type: 'array',
    description: 'Office and retail cleaning solutions',
    properties: [
      {
        name: 'serviceName',
        type: 'string',
        description: 'Business cleaning solution',
        enum: ['Daily Janitorial', 'Weekend Deep Clean'],
      },
      {
        name: 'targetFacility',
        type: 'string',
        description: 'Type of commercial space',
        enum: ['Office', 'Retail'],
      },
    ],
  },
  {
    name: 'ProductSales',
    type: 'array',
    description: 'Cleaning supplies for purchase',
    properties: [
      {
        name: 'productName',
        type: 'string',
        description: 'Eco-friendly cleaning product',
        enum: ['Citrus Concentrate', 'Reusable Bamboo Cloths'],
      },
      {
        name: 'category',
        type: 'string',
        description: 'Type of product',
        enum: ['Multi-surface', 'Accessories'],
      },
    ],
  },
  {
    name: 'SpecializedServices',
    type: 'array',
    description: 'Ad-hoc cleaning requests',
    properties: [
      {
        name: 'serviceName',
        type: 'string',
        description: 'One-time intensive service',
        enum: ['Carpet Steam', 'Move-In/Move-Out Prep'],
      },
    ],
  },
];

// ===================== Italian Restaurant Examples =====================

export const italianRestaurantStep1Example: SchemaBlueprintExample = {
  categories: [
    {
      name: 'ClassicPizzas',
      type: 'array',
      description: 'Traditional wood-fired pizzas',
      properties: [
        { name: 'name', type: 'string', description: 'Traditional Neapolitan pizza selection' },
        { name: 'crust', type: 'string', description: 'Type of crust selected' },
      ],
    },
    {
      name: 'GourmetPizzas',
      type: 'array',
      description: "Chef's special creation pizzas",
      properties: [
        { name: 'name', type: 'string', description: 'Specialty gourmet pizza selection' },
        { name: 'baseSauce', type: 'string', description: 'The sauce base used for the pizza' },
        { name: 'crust', type: 'string', description: 'Type of crust selected' },
      ],
    },
    {
      name: 'Antipasti',
      type: 'array',
      description: 'Starters to share',
      properties: [
        { name: 'name', type: 'string', description: 'Starters and sharing platters' },
      ],
    },
    {
      name: 'Desserts',
      type: 'array',
      description: 'End of meal sweets',
      properties: [
        { name: 'name', type: 'string', description: 'Sweet treats' },
      ],
    },
  ],
};

export const italianRestaurantEnrichmentExamples: EnrichedCategoryExample[] = [
  {
    name: 'ClassicPizzas',
    type: 'array',
    description: 'Traditional wood-fired pizzas',
    properties: [
      {
        name: 'name',
        type: 'string',
        description: 'Traditional Neapolitan pizza selection',
        enum: ['Margherita D.O.P', 'Marinara'],
      },
      {
        name: 'crust',
        type: 'string',
        description: 'Type of crust selected (defaults to Traditional if unspecified)',
        enum: ['Traditional', 'Gluten-Free', 'Sourdough'],
      },
    ],
  },
  {
    name: 'GourmetPizzas',
    type: 'array',
    description: "Chef's special creation pizzas",
    properties: [
      {
        name: 'name',
        type: 'string',
        description: 'Specialty gourmet pizza selection',
        enum: ['Truffle & Porcini', 'Spicy Salame'],
      },
      {
        name: 'baseSauce',
        type: 'string',
        description: 'The sauce base used for the pizza',
        enum: ['Tomato', 'White Base'],
      },
      {
        name: 'crust',
        type: 'string',
        description: 'Type of crust selected',
        enum: ['Traditional', 'Gluten-Free', 'Sourdough'],
      },
    ],
  },
  {
    name: 'Antipasti',
    type: 'array',
    description: 'Starters to share',
    properties: [
      {
        name: 'name',
        type: 'string',
        description: 'Starters and sharing platters',
        enum: ['Burrata Board', 'Cured Meats Selection'],
      },
    ],
  },
  {
    name: 'Desserts',
    type: 'array',
    description: 'End of meal sweets',
    properties: [
      {
        name: 'name',
        type: 'string',
        description: 'Sweet treats',
        enum: ['Homemade Tiramisu', 'Cannoli Siciliani'],
      },
    ],
  },
];

// ===================== Lakeside Retreat Examples =====================

export const lakesideRetreatStep1Example: SchemaBlueprintExample = {
  categories: [
    {
      name: 'Accommodations',
      type: 'array',
      description: 'Overnight stay options',
      properties: [
        { name: 'type', type: 'string', description: 'Style of lodging' },
        { name: 'capacity', type: 'string', description: 'Max occupancy' },
        { name: 'amenities', type: 'array', description: 'Features included in the accommodation' },
      ],
    },
    {
      name: 'EquipmentRentals',
      type: 'array',
      description: 'Outdoor gear for rent',
      properties: [
        { name: 'item', type: 'string', description: 'Item available for rent' },
        { name: 'variant', type: 'string', description: 'Type or size of equipment' },
      ],
    },
    {
      name: 'Activities',
      type: 'array',
      description: 'Daily guest experiences',
      properties: [
        { name: 'name', type: 'string', description: 'Event or class' },
        { name: 'type', type: 'string', description: 'Whether the activity is complimentary or requires a ticket' },
      ],
    },
    {
      name: 'DiningOptions',
      type: 'array',
      description: 'Food and meal services',
      properties: [
        { name: 'name', type: 'string', description: 'Food service offering' },
        { name: 'contents', type: 'string', description: 'Details of the food provided' },
      ],
    },
  ],
};

export const lakesideRetreatEnrichmentExamples: EnrichedCategoryExample[] = [
  {
    name: 'Accommodations',
    type: 'array',
    description: 'Overnight stay options',
    properties: [
      {
        name: 'type',
        type: 'string',
        description: 'Style of lodging',
        enum: ['Lakefront Cabin', 'Forest Yurt'],
      },
      {
        name: 'capacity',
        type: 'string',
        description: 'Max occupancy',
        enum: ['Sleeps 2', 'Sleeps 4'],
      },
      {
        name: 'amenities',
        type: 'array',
        description: 'Features included in the accommodation',
        itemType: 'string',
        enum: ['Full Kitchen', 'No Kitchen'],
      },
    ],
  },
  {
    name: 'EquipmentRentals',
    type: 'array',
    description: 'Outdoor gear for rent',
    properties: [
      {
        name: 'item',
        type: 'string',
        description: 'Item available for rent',
        enum: ['Kayaks', 'Fishing Rods'],
      },
      {
        name: 'variant',
        type: 'string',
        description: 'Type or size of equipment (defaults to Standard if unspecified)',
        enum: ['Single', 'Double', 'Standard'],
      },
    ],
  },
  {
    name: 'Activities',
    type: 'array',
    description: 'Daily guest experiences',
    properties: [
      {
        name: 'name',
        type: 'string',
        description: 'Event or class',
        enum: ['Morning Yoga', 'Sunset Boat Tour'],
      },
      {
        name: 'type',
        type: 'string',
        description: 'Whether the activity is complimentary or requires a ticket',
        enum: ['Free', 'Paid Ticket'],
      },
    ],
  },
  {
    name: 'DiningOptions',
    type: 'array',
    description: 'Food and meal services',
    properties: [
      {
        name: 'name',
        type: 'string',
        description: 'Food service offering',
        enum: ['Breakfast Basket', 'BBQ Kit'],
      },
      {
        name: 'contents',
        type: 'string',
        description: 'Details of the food provided (e.g. Raw meats + veggies)',
      },
    ],
  },
];

export const cleaningServicesExample: OfferingExample = {
  factsAboutBusiness: `EcoSparkle Cleaning offers two main service tracks:
  'Residential' (Houses, Apartments) and 'Commercial' (Offices, Retail).
  Residential plans include 'The Weekly Shine' ($150/week, Basic upkeep) and 'The Deep Polish' ($250, Includes appliances and windows).
  For Commercial clients, we offer 'Daily Janitorial' ($100/day) and 'Weekend Deep Clean' ($300).
  We also sell our proprietary products: 'Citrus Concentrate' ($20/bottle, Multi-surface) and 'Reusable Bamboo Cloths' ($15/set).
  Specialized one-off services include 'Carpet Steam' ($150) and 'Move-In/Move-Out Prep' ($200).
  We require 48-hour advance notice for all services.
  Cancellations within 24 hours may incur a 50% fee. We serve the local metropolitan area only.
  All our products are eco-friendly and guaranteed for 30 days.
  Payment is due upon completion of services.
  Minimum order is $50. Tax is 1.5% for orders under $500 and 1.2% for orders $500 and above.
  Processing fee is $7.5.
  Required contact info and service selection. Must have at least one service selected. Phone must be valid format.`,
  offeringsJsonSchema: {
    '$schema': 'https://json-schema.org/draft/2020-12/schema#',
    title: 'BusinessOfferings',
    type: 'object',
    properties: {
      residentialServices: { $ref: '#/$defs/ResidentialServices' },
      commercialServices: { $ref: '#/$defs/CommercialServices' },
      productSales: { $ref: '#/$defs/ProductSales' },
      specializedServices: { $ref: '#/$defs/SpecializedServices' },
    },
    $defs: {
      ResidentialServices: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            planName: {
              enum: ['The Weekly Shine', 'The Deep Polish'],
              title: 'Plan Name',
              description: 'Recurring residential cleaning tier',
            },
            targetProperty: {
              enum: ['House', 'Apartment'],
              title: 'Property Type',
              description: 'Type of home served',
            },
            inclusions: {
              type: 'array',
              items: {
                enum: ['Basic Upkeep', 'Appliances', 'Windows'],
                title: 'Included Task',
                description: 'Specific cleaning task included',
              },
              title: 'Scope of Work',
              description: 'Tasks covered by the plan',
            },
          },
        },
        title: 'Residential Plans',
        description: 'Home cleaning subscriptions',
      },
      CommercialServices: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            serviceName: {
              enum: ['Daily Janitorial', 'Weekend Deep Clean'],
              title: 'Service Name',
              description: 'Business cleaning solution',
            },
            targetFacility: {
              enum: ['Office', 'Retail'],
              title: 'Facility Type',
              description: 'Type of commercial space',
            },
          },
        },
        title: 'Commercial Services',
        description: 'Office and retail cleaning solutions',
      },
      ProductSales: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            productName: {
              enum: ['Citrus Concentrate', 'Reusable Bamboo Cloths'],
              title: 'Product Name',
              description: 'Eco-friendly cleaning product',
            },
            category: {
              enum: ['Multi-surface', 'Accessories'],
              title: 'Category',
              description: 'Type of product',
            },
          },
        },
        title: 'Product Scatalog',
        description: 'Cleaning supplies for purchase',
      },
      SpecializedServices: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            serviceName: {
              enum: ['Carpet Steam', 'Move-In/Move-Out Prep'],
              title: 'Service Name',
              description: 'One-time intensive service',
            },
          },
        },
        title: 'Specialized Services',
        description: 'Ad-hoc cleaning requests',
      },
    },
  },
  offeringsTsTypes: `/**
 * Recurring residential cleaning tier
 */
export type PlanName = "The Weekly Shine" | "The Deep Polish";
/**
 * Type of home served
 */
export type PropertyType = "House" | "Apartment";
/**
 * Specific cleaning task included
 */
export type IncludedTask = "Basic Upkeep" | "Appliances" | "Windows";
/**
 * Tasks covered by the plan
 */
export type ScopeOfWork = IncludedTask[];
/**
 * Home cleaning subscriptions
 */
export type ResidentialPlans = {
  planName?: PlanName;
  targetProperty?: PropertyType;
  inclusions?: ScopeOfWork;
  [k: string]: unknown;
}[];
/**
 * Business cleaning solution
 */
export type ServiceName = "Daily Janitorial" | "Weekend Deep Clean";
/**
 * Type of commercial space
 */
export type FacilityType = "Office" | "Retail";
/**
 * Office and retail cleaning solutions
 */
export type CommercialServices = {
  serviceName?: ServiceName;
  targetFacility?: FacilityType;
  [k: string]: unknown;
}[];
/**
 * Eco-friendly cleaning product
 */
export type ProductName = "Citrus Concentrate" | "Reusable Bamboo Cloths";
/**
 * Type of product
 */
export type Category = "Multi-surface" | "Accessories";
/**
 * Cleaning supplies for purchase
 */
export type ProductScatalog = {
  productName?: ProductName;
  category?: Category;
  [k: string]: unknown;
}[];
/**
 * One-time intensive service
 */
export type ServiceName1 = "Carpet Steam" | "Move-In/Move-Out Prep";
/**
 * Ad-hoc cleaning requests
 */
export type SpecializedServices = {
  serviceName?: ServiceName1;
  [k: string]: unknown;
}[];

export interface BusinessOfferings {
  residentialServices?: ResidentialPlans;
  commercialServices?: CommercialServices;
  productSales?: ProductScatalog;
  specializedServices?: SpecializedServices;
  [k: string]: unknown;
}`,
  orderJsonSchema: {
    '$schema': 'https://json-schema.org/draft/2020-12/schema#',
    title: 'OrderInput',
    type: 'object',
    properties: {
      clientType: {
        enum: ['Residential', 'Commercial'],
        title: 'Client Type',
        description: 'Category of customer',
      },
      residentialPlan: {
        allOf: [{ $ref: '#/$defs/ResidentialServices/items' }],
        title: 'Residential Plan Selection',
        description: 'Chosen plan for home cleaning',
      },
      commercialService: {
        allOf: [{ $ref: '#/$defs/CommercialServices/items' }],
        title: 'Commercial Service Selection',
        description: 'Chosen service for business cleaning',
      },
      addOns: {
        type: 'array',
        items: { $ref: '#/$defs/SpecializedServices/items' },
        title: 'Add-on Services',
        description: 'Additional one-time services requested',
      },
      suppliesOrder: {
        type: 'array',
        items: {
          allOf: [
            { $ref: '#/$defs/ProductSales/items' },
            {
              type: 'object',
              properties: {
                quantity: { type: 'integer', title: 'Quantity', description: 'Units to purchase' },
              },
            },
          ],
        },
        title: 'Supplies Order',
        description: 'Cleaning products to be delivered',
      },
      preferredDate: {
        type: 'string',
        title: 'Preferred Date',
        description: 'Requested service date (Format: YYYY-MM-DD)',
      },
    },
  },
  orderTsSchema: `/**
 * Category of customer
 */
export type ClientType = "Residential" | "Commercial";
/**
 * Chosen plan for home cleaning
 */
export type ResidentialPlanSelection = Items;
/**
 * Recurring residential cleaning tier
 */
export type PlanName = "The Weekly Shine" | "The Deep Polish";
/**
 * Type of home served
 */
export type PropertyType = "House" | "Apartment";
/**
 * Specific cleaning task included
 */
export type IncludedTask = "Basic Upkeep" | "Appliances" | "Windows";
/**
 * Tasks covered by the plan
 */
export type ScopeOfWork = IncludedTask[];
/**
 * Chosen service for business cleaning
 */
export type CommercialServiceSelection = Items1;
/**
 * Business cleaning solution
 */
export type ServiceName = "Daily Janitorial" | "Weekend Deep Clean";
/**
 * Type of commercial space
 */
export type FacilityType = "Office" | "Retail";
/**
 * One-time intensive service
 */
export type ServiceName1 = "Carpet Steam" | "Move-In/Move-Out Prep";
/**
 * Additional one-time services requested
 */
export type AddOnServices = Items2[];
/**
 * Eco-friendly cleaning product
 */
export type ProductName = "Citrus Concentrate" | "Reusable Bamboo Cloths";
/**
 * Type of product
 */
export type Category = "Multi-surface" | "Accessories";
/**
 * Units to purchase
 */
export type Quantity = number;
/**
 * Cleaning products to be delivered
 */
export type SuppliesOrder = (Items3 & {
  quantity?: Quantity;
  [k: string]: unknown;
})[];
/**
 * Requested service date (Format: YYYY-MM-DD)
 */
export type PreferredDate = string;

export interface OrderInput {
  clientType?: ClientType;
  residentialPlan?: ResidentialPlanSelection;
  commercialService?: CommercialServiceSelection;
  addOns?: AddOnServices;
  suppliesOrder?: SuppliesOrder;
  preferredDate?: PreferredDate;
  [k: string]: unknown;
}
export interface Items {
  planName?: PlanName;
  targetProperty?: PropertyType;
  inclusions?: ScopeOfWork;
  [k: string]: unknown;
}
export interface Items1 {
  serviceName?: ServiceName;
  targetFacility?: FacilityType;
  [k: string]: unknown;
}
export interface Items2 {
  serviceName?: ServiceName1;
  [k: string]: unknown;
}
export interface Items3 {
  productName?: ProductName;
  category?: Category;
  [k: string]: unknown;
}`,
  pricingFormula: `function quoteOrder(order: OrderInput): QuoteResult {
    const WEEKLY_SHINE_PRICE = 150;
    const DEEP_POLISH_PRICE = 250;
    const DAILY_JANITORIAL_PRICE = 100;
    const WEEKEND_DEEP_CLEAN_PRICE = 300;
    const CITRUS_CONCENTRATE_PRICE = 20;
    const BAMBOO_CLOTHS_PRICE = 15;
    const CARPET_STEAM_PRICE = 150;
    const MOVE_IN_MOVE_OUT_PRICE = 200;
    const MINIMUM_ORDER = 50;
    const TAX_RATE_UNDER_500 = 0.015;
    const TAX_RATE_500_AND_OVER = 0.012;
    const PROCESSING_FEE = 7.5;

    const errors: QuoteError[] = [];
    const pricingCalculationBacktrace: BacktraceCalculationStep = {
      operation: 'start',
      description: 'Starting pricing calculation for EcoSparkle Cleaning',
      subTasks: []
    };

    pricingCalculationBacktrace.subTasks.push({
      operation: 'subtotal_calculation',
      description: 'Calculating subtotal for all services and products',
      subTasks: []
    });

    let subtotal = 0;

    // 1. Residential Plan Calculation
    if (order.clientType === 'Residential' && order.residentialPlan) {
      const plan = order.residentialPlan;
      let planPrice = 0;

      switch (plan.planName) {
        case 'The Weekly Shine':
          planPrice = WEEKLY_SHINE_PRICE;
          break;
        case 'The Deep Polish':
          planPrice = DEEP_POLISH_PRICE;
          break;
        case undefined:
            break;
        default:
          errors.push({ code: 'INCORRECT_INPUT_VALUE', message: 'Unknown residential plan: ' + plan.planName });
      }

      if (planPrice > 0) {
        subtotal += planPrice;
        pricingCalculationBacktrace.subTasks[0].subTasks.push({
          operation: 'residential_plan',
          description: 'Residential Plan (' + plan.planName + '): $' + planPrice,
          subTasks: []
        });
      }
    }

    // 2. Commercial Service Calculation
    if (order.clientType === 'Commercial' && order.commercialService) {
      const service = order.commercialService;
      let servicePrice = 0;

      switch (service.serviceName) {
        case 'Daily Janitorial':
          servicePrice = DAILY_JANITORIAL_PRICE;
          break;
        case 'Weekend Deep Clean':
          servicePrice = WEEKEND_DEEP_CLEAN_PRICE;
          break;
        case undefined:
            break;
        default:
          errors.push({ code: 'INCORRECT_INPUT_VALUE', message: 'Unknown commercial service: ' + service.serviceName });
      }

      if (servicePrice > 0) {
        subtotal += servicePrice;
        pricingCalculationBacktrace.subTasks[0].subTasks.push({
          operation: 'commercial_service',
          description: 'Commercial Service (' + service.serviceName + '): $' + servicePrice,
          subTasks: []
        });
      }
    }

    // 3. Add-ons
    if (order.addOns) {
      for (const addon of order.addOns) {
        let addonPrice = 0;
        switch (addon.serviceName) {
          case 'Carpet Steam':
            addonPrice = CARPET_STEAM_PRICE;
            break;
          case 'Move-In/Move-Out Prep':
            addonPrice = MOVE_IN_MOVE_OUT_PRICE;
            break;
          default:
            errors.push({ code: 'INCORRECT_INPUT_VALUE', message: 'Unknown add-on service: ' + addon.serviceName });
        }

        if (addonPrice > 0) {
          subtotal += addonPrice;
          pricingCalculationBacktrace.subTasks[0].subTasks.push({
            operation: 'addon_service',
            description: 'Add-on (' + addon.serviceName + '): $' + addonPrice,
            subTasks: []
          });
        }
      }
    }

    // 4. Products/Supplies
    if (order.suppliesOrder) {
      for (const product of order.suppliesOrder) {
        let unitPrice = 0;
        switch (product.productName) {
          case 'Citrus Concentrate':
            unitPrice = CITRUS_CONCENTRATE_PRICE;
            break;
          case 'Reusable Bamboo Cloths':
            unitPrice = BAMBOO_CLOTHS_PRICE;
            break;
          default:
            errors.push({ code: 'INCORRECT_INPUT_VALUE', message: 'Unknown product: ' + product.productName });
        }

        const qty = product.quantity || 0;
        if (unitPrice > 0 && qty > 0) {
          subtotal += unitPrice * qty;
          pricingCalculationBacktrace.subTasks[0].subTasks.push({
            operation: 'product_supply',
            description: 'Product (' + product.productName + ') x ' + qty + ': $' + (unitPrice * qty),
            subTasks: []
          });
        }
      }
    }
    
    if (errors.length > 0) {
        return { errors };
    }

    pricingCalculationBacktrace.subTasks.push({ operation: 'minimum_order_check', description: 'Checking minimum order requirement', subTasks: [] });

    if (subtotal < MINIMUM_ORDER) {
      return { errors: [{ code: 'QUOTATION_RULE_VIOLATION', message: 'Minimum order must be $' + MINIMUM_ORDER }] };
    }
    
    pricingCalculationBacktrace.subTasks[1].subTasks.push({ operation: 'min_order_met', description: 'Subtotal $' + subtotal + ' meets minimum $' + MINIMUM_ORDER, subTasks: [] });

    // Fees & Tax
    const processingFee = PROCESSING_FEE;
    const taxableAmount = subtotal + processingFee;
    const taxRate = subtotal < 500 ? TAX_RATE_UNDER_500 : TAX_RATE_500_AND_OVER;
    const taxAmount = taxableAmount * taxRate;
    const finalTotal = taxableAmount + taxAmount;

    pricingCalculationBacktrace.subTasks.push({
      operation: 'final_calculation',
      description: 'Calculating fees, tax, and total',
      subTasks: [
        { operation: 'processing_fee', description: 'Processing Fee: $' + processingFee, subTasks: [] },
        { operation: 'tax_calc', description: 'Tax (' + (taxRate * 100) + '% on $' + taxableAmount + '): $' + taxAmount.toFixed(2), subTasks: [] },
        { operation: 'final_total', description: 'Total: $' + finalTotal.toFixed(2), subTasks: [] }
      ]
    });

    return { total: Number(finalTotal.toFixed(2)), pricingCalculationBacktrace };
  }`,
  validationFunction: `function validateOrder(order: OrderInput): OrderValidationResult {
  const errors: OrderValidationError[] = [];
  const validationBacktrace: ValidationBacktraceStep = {
    operation: 'start',
    description: 'Starting order validation for EcoSparkle Cleaning',
    subTasks: []
  };

  validationBacktrace.subTasks.push({
    operation: 'basic_fields_validation',
    description: 'Validating required basic fields',
    subTasks: []
  });

  // Validate Client Type
  if (!order.clientType) {
    errors.push({ code: 'MISSING_REQUIRED_FIELD', message: 'Client Type is required', path: 'clientType' });
    validationBacktrace.subTasks[0].subTasks.push({ operation: 'client_type_check', description: 'ERROR: Client Type is missing', subTasks: [] });
  } else {
    validationBacktrace.subTasks[0].subTasks.push({ operation: 'client_type_check', description: 'Client Type provided: ' + order.clientType, subTasks: [] });
  }

  // Validate Preferred Date Format (YYYY-MM-DD)
  const dateRegex = /^\\d{4}-\\d{2}-\\d{2}$/;
  if (!order.preferredDate) {
    errors.push({ code: 'MISSING_REQUIRED_FIELD', message: 'Preferred Date is required', path: 'preferredDate' });
    validationBacktrace.subTasks[0].subTasks.push({ operation: 'date_check', description: 'ERROR: Preferred Date is missing', subTasks: [] });
  } else if (!dateRegex.test(order.preferredDate)) {
    errors.push({ code: 'INVALID_FORMAT', message: 'Preferred Date must be in YYYY-MM-DD format', path: 'preferredDate' });
    validationBacktrace.subTasks[0].subTasks.push({ operation: 'date_format_check', description: 'ERROR: Invalid date format: ' + order.preferredDate, subTasks: [] });
  } else {
    validationBacktrace.subTasks[0].subTasks.push({ operation: 'date_format_check', description: 'Date format valid: ' + order.preferredDate, subTasks: [] });
  }

  validationBacktrace.subTasks.push({
    operation: 'service_logic_validation',
    description: 'Validating service selection logic based on Client Type',
    subTasks: []
  });

  // Logic based on Client Type
  if (order.clientType === 'Residential') {
    if (!order.residentialPlan) {
      errors.push({ code: 'MISSING_REQUIRED_FIELD', message: 'Residential Plan is required for Residential clients', path: 'residentialPlan' });
      validationBacktrace.subTasks[1].subTasks.push({ operation: 'residential_plan_check', description: 'ERROR: Residential Plan missing for Residential client', subTasks: [] });
    } else {
        const validPlans = ["The Weekly Shine", "The Deep Polish"];
        if (order.residentialPlan.planName && !validPlans.includes(order.residentialPlan.planName)) {
             errors.push({ code: 'INVALID_VALUE', message: 'Invalid Residential Plan name', path: 'residentialPlan.planName' });
             validationBacktrace.subTasks[1].subTasks.push({ operation: 'residential_plan_check', description: 'ERROR: Invalid Plan name: ' + order.residentialPlan.planName, subTasks: [] });
        } else {
             validationBacktrace.subTasks[1].subTasks.push({ operation: 'residential_plan_check', description: 'Residential Plan selected: ' + order.residentialPlan.planName, subTasks: [] });
        }
    }
  } else if (order.clientType === 'Commercial') {
    if (!order.commercialService) {
      errors.push({ code: 'MISSING_REQUIRED_FIELD', message: 'Commercial Service is required for Commercial clients', path: 'commercialService' });
      validationBacktrace.subTasks[1].subTasks.push({ operation: 'commercial_service_check', description: 'ERROR: Commercial Service missing for Commercial client', subTasks: [] });
    } else {
         const validServices = ["Daily Janitorial", "Weekend Deep Clean"];
         if (order.commercialService.serviceName && !validServices.includes(order.commercialService.serviceName)) {
             errors.push({ code: 'INVALID_VALUE', message: 'Invalid Commercial Service name', path: 'commercialService.serviceName' });
             validationBacktrace.subTasks[1].subTasks.push({ operation: 'commercial_service_check', description: 'ERROR: Invalid Service name: ' + order.commercialService.serviceName, subTasks: [] });
         } else {
             validationBacktrace.subTasks[1].subTasks.push({ operation: 'commercial_service_check', description: 'Commercial Service selected: ' + order.commercialService.serviceName, subTasks: [] });
         }
    }
  }

  const isValid = errors.length === 0;
  return { isValid, validationBacktrace, errors };
}`,
  schedulingTransformationFunction: `function transformToCheckAvailability(order: OrderInput): SchedulingTransformationResult {
  const errors: SchedulingTransformationError[] = [];
  const validationBacktrace: ValidationBacktraceStep = {
    operation: 'start',
    description: 'Starting scheduling transformation for EcoSparkle Cleaning',
    subTasks: []
  };

  validationBacktrace.subTasks.push({
    operation: 'parameter_extraction',
    description: 'Extracting scheduling parameters from order input',
    subTasks: []
  });

  if (!order.preferredDate) {
    errors.push({ code: 'MISSING_REQUIRED_FIELD', message: 'Preferred Date is required for scheduling', path: 'preferredDate' });
    validationBacktrace.subTasks[0].subTasks.push({ operation: 'date_check', description: 'ERROR: Preferred Date is missing', subTasks: [] });
    return { errors, validationBacktrace };
  }

  validationBacktrace.subTasks[0].subTasks.push({ operation: 'date_check', description: 'Preferred Date found: ' + order.preferredDate, subTasks: [] });

  const START_HOUR = 8;
  const END_HOUR = 18;
  const TIMEZONE = 'UTC';

  try {
    const timeMin = new Date(order.preferredDate + 'T00:00:00Z');
    timeMin.setUTCHours(START_HOUR, 0, 0, 0);

    const timeMax = new Date(order.preferredDate + 'T00:00:00Z');
    timeMax.setUTCHours(END_HOUR, 0, 0, 0);

    validationBacktrace.subTasks.push({
      operation: 'iso_conversion',
      description: 'Converting dates to ISO 8601 format',
      subTasks: [
        { operation: 'format_min', description: 'timeMin: ' + timeMin.toISOString(), subTasks: [] },
        { operation: 'format_max', description: 'timeMax: ' + timeMax.toISOString(), subTasks: [] }
      ]
    });

    return {
      params: {
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString()
      },
      validationBacktrace
    };
  } catch (e) {
    errors.push({ code: 'INVALID_DATE', message: 'Could not parse preferredDate: ' + order.preferredDate, path: 'preferredDate' });
    return { errors, validationBacktrace };
  }
}`
};

export const italianRestaurantExample: OfferingExample = {
  factsAboutBusiness: "At Pizzeria Napoli, we specialize in wood-fired pizzas. Our Classics include the 'Margherita D.O.P' and 'Marinara'. Our Gourmet line features the 'Truffle & Porcini' (white base) and 'Spicy Salame' (tomato base). Customers can customize any pizza with a 'Gluten-Free Crust' or 'Sourdough Crust'. We also offer 'Antipasti' platters: 'Burrata Board' and 'Cured Meats Selection'. For dessert, we have 'Homemade Tiramisu' and 'Cannoli Siciliani'.",
  offeringsJsonSchema: {
    '$schema': 'https://json-schema.org/draft/2020-12/schema#',
    title: 'BusinessOfferings',
    type: 'object',
    properties: {
      classicPizzas: { $ref: '#/$defs/ClassicPizzas' },
      gourmetPizzas: { $ref: '#/$defs/GourmetPizzas' },
      antipasti: { $ref: '#/$defs/Antipasti' },
      desserts: { $ref: '#/$defs/Desserts' },
    },
    $defs: {
      ClassicPizzas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: {
              enum: ['Margherita D.O.P', 'Marinara'],
              title: 'Pizza Name',
              description: 'Traditional Neapolitan pizza selection',
            },
            crust: {
              enum: ['Traditional', 'Gluten-Free', 'Sourdough'],
              title: 'Crust Choice',
              description: 'Type of crust selected (defaults to Traditional if unspecified)',
            },
          },
        },
        title: 'Classic Pizzas',
        description: 'Traditional wood-fired pizzas',
      },
      GourmetPizzas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: {
              enum: ['Truffle & Porcini', 'Spicy Salame'],
              title: 'Pizza Name',
              description: 'Specialty gourmet pizza selection',
            },
            baseSauce: {
              enum: ['Tomato', 'White Base'],
              title: 'Base Sauce',
              description: 'The sauce base used for the pizza',
            },
            crust: {
              enum: ['Traditional', 'Gluten-Free', 'Sourdough'],
              title: 'Crust Choice',
              description: 'Type of crust selected',
            },
          },
        },
        title: 'Gourmet Pizzas',
        description: "Chef's special creation pizzas",
      },
      Antipasti: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: {
              enum: ['Burrata Board', 'Cured Meats Selection'],
              title: 'Platter Name',
              description: 'Starters and sharing platters',
            },
          },
        },
        title: 'Antipasti',
        description: 'Starters to share',
      },
      Desserts: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: {
              enum: ['Homemade Tiramisu', 'Cannoli Siciliani'],
              title: 'Dessert Name',
              description: 'Sweet treats',
            },
          },
        },
        title: 'Desserts',
        description: 'End of meal sweets',
      },
    },
  },
  offeringsTsTypes: `/**
 * Traditional Neapolitan pizza selection
 */
export type PizzaName = "Margherita D.O.P" | "Marinara";
/**
 * Type of crust selected (defaults to Traditional if unspecified)
 */
export type CrustChoice = "Traditional" | "Gluten-Free" | "Sourdough";
/**
 * Traditional wood-fired pizzas
 */
export type ClassicPizzas = {
  name?: PizzaName;
  crust?: CrustChoice;
  [k: string]: unknown;
}[];
/**
 * Specialty gourmet pizza selection
 */
export type PizzaName1 = "Truffle & Porcini" | "Spicy Salame";
/**
 * The sauce base used for the pizza
 */
export type BaseSauce = "Tomato" | "White Base";
/**
 * Type of crust selected
 */
export type CrustChoice1 = "Traditional" | "Gluten-Free" | "Sourdough";
/**
 * Chef's special creation pizzas
 */
export type GourmetPizzas = {
  name?: PizzaName1;
  baseSauce?: BaseSauce;
  crust?: CrustChoice1;
  [k: string]: unknown;
}[];
/**
 * Starters and sharing platters
 */
export type PlatterName = "Burrata Board" | "Cured Meats Selection";
/**
 * Starters to share
 */
export type Antipasti = {
  name?: PlatterName;
  [k: string]: unknown;
}[];
/**
 * Sweet treats
 */
export type DessertName = "Homemade Tiramisu" | "Cannoli Siciliani";
/**
 * End of meal sweets
 */
export type Desserts = {
  name?: DessertName;
  [k: string]: unknown;
}[];

export interface BusinessOfferings {
  classicPizzas?: ClassicPizzas;
  gourmetPizzas?: GourmetPizzas;
  antipasti?: Antipasti;
  desserts?: Desserts;
  [k: string]: unknown;
}`,
  orderJsonSchema: {
    '$schema': 'https://json-schema.org/draft/2020-12/schema#',
    title: 'OrderInput',
    type: 'object',
    properties: {
      diningMethod: {
        enum: ['Dine-in', 'Takeout'],
        title: 'Dining Method',
        description: 'Whether to eat at the restaurant or pick up',
      },
      partySize: {
        type: 'integer',
        title: 'Party Size',
        description: 'Number of guests (if Dine-in)',
      },
      pickupTime: {
        type: 'string',
        title: 'Pickup Time',
        description: 'Requested time for collection (Format: HH:mm)',
      },
      pizzas: {
        type: 'array',
        items: {
          anyOf: [
            {
              allOf: [
                { $ref: '#/$defs/ClassicPizzas/items' },
                {
                  type: 'object',
                  properties: {
                    quantity: { type: 'integer', title: 'Quantity', description: 'Number of pizzas' },
                  },
                },
              ],
            },
            {
              allOf: [
                { $ref: '#/$defs/GourmetPizzas/items' },
                {
                  type: 'object',
                  properties: {
                    quantity: { type: 'integer', title: 'Quantity', description: 'Number of pizzas' },
                  },
                },
              ],
            },
          ],
        },
        title: 'Pizza Selection',
        description: 'List of pizzas to order',
      },
      starters: {
        type: 'array',
        items: {
          allOf: [
            { $ref: '#/$defs/Antipasti/items' },
            {
              type: 'object',
              properties: {
                quantity: { type: 'integer', title: 'Quantity', description: 'Number of platters' },
              },
            },
          ],
        },
        title: 'Starters',
        description: 'Selected antipasti',
      },
    },
  }
};

export const lakesideRetreatExample: OfferingExample = {
  factsAboutBusiness: "Whispering Pines Retreat offers 'Lakefront Cabins' (Sleeps 4, Full Kitchen) and 'Forest Yurts' (Sleeps 2, No Kitchen). Guests can rent equipment: 'Kayaks' (Single/Double) and 'Fishing Rods'. We host daily activities: 'Morning Yoga' (Free) and 'Sunset Boat Tour' (Paid ticket). Dining options include 'Breakfast Basket' delivery and 'BBQ Kit' (Raw meats + veggies for grilling).",
  offeringsJsonSchema: {
    '$schema': 'https://json-schema.org/draft/2020-12/schema#',
    title: 'BusinessOfferings',
    type: 'object',
    properties: {
      accommodations: { $ref: '#/$defs/Accommodations' },
      equipmentRentals: { $ref: '#/$defs/EquipmentRentals' },
      activities: { $ref: '#/$defs/Activities' },
      diningOptions: { $ref: '#/$defs/DiningOptions' },
    },
    $defs: {
      Accommodations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            type: {
              enum: ['Lakefront Cabin', 'Forest Yurt'],
              title: 'Unit Type',
              description: 'Style of lodging',
            },
            capacity: {
              enum: ['Sleeps 2', 'Sleeps 4'],
              title: 'Guest Capacity',
              description: 'Max occupancy',
            },
            amenities: {
              type: 'array',
              items: {
                enum: ['Full Kitchen', 'No Kitchen'],
                title: 'Amenity',
                description: 'Key feature of the unit',
              },
              title: 'Unit Amenities',
              description: 'Features included in the accommodation',
            },
          },
        },
        title: 'Lodging',
        description: 'Overnight stay options',
      },
      EquipmentRentals: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            item: {
              enum: ['Kayaks', 'Fishing Rods'],
              title: 'Equipment',
              description: 'Item available for rent',
            },
            variant: {
              enum: ['Single', 'Double', 'Standard'],
              title: 'Variant',
              description: 'Type or size of equipment (defaults to Standard if unspecified)',
            },
          },
        },
        title: 'Rentals',
        description: 'Outdoor gear for rent',
      },
      Activities: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: {
              enum: ['Morning Yoga', 'Sunset Boat Tour'],
              title: 'Activity Name',
              description: 'Event or class',
            },
            type: {
              enum: ['Free', 'Paid Ticket'],
              title: 'Cost Type',
              description: 'Whether the activity is complimentary or requires a ticket',
            },
          },
        },
        title: 'Activities',
        description: 'Daily guest experiences',
      },
      DiningOptions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: {
              enum: ['Breakfast Basket', 'BBQ Kit'],
              title: 'Option Name',
              description: 'Food service offering',
            },
            contents: {
              type: 'string',
              title: 'Description',
              description: 'Details of the food provided (e.g. Raw meats + veggies)',
            },
          },
        },
        title: 'Dining',
        description: 'Food and meal services',
      },
    },
  },
  offeringsTsTypes: `/**
 * Style of lodging
 */
export type UnitType = "Lakefront Cabin" | "Forest Yurt";
/**
 * Max occupancy
 */
export type GuestCapacity = "Sleeps 2" | "Sleeps 4";
/**
 * Key feature of the unit
 */
export type Amenity = "Full Kitchen" | "No Kitchen";
/**
 * Features included in the accommodation
 */
export type UnitAmenities = Amenity[];
/**
 * Overnight stay options
 */
export type Lodging = {
  type?: UnitType;
  capacity?: GuestCapacity;
  amenities?: UnitAmenities;
  [k: string]: unknown;
}[];
/**
 * Item available for rent
 */
export type Equipment = "Kayaks" | "Fishing Rods";
/**
 * Type or size of equipment (defaults to Standard if unspecified)
 */
export type Variant = "Single" | "Double" | "Standard";
/**
 * Outdoor gear for rent
 */
export type Rentals = {
  item?: Equipment;
  variant?: Variant;
  [k: string]: unknown;
}[];
/**
 * Event or class
 */
export type ActivityName = "Morning Yoga" | "Sunset Boat Tour";
/**
 * Whether the activity is complimentary or requires a ticket
 */
export type CostType = "Free" | "Paid Ticket";
/**
 * Daily guest experiences
 */
export type Activities = {
  name?: ActivityName;
  type?: CostType;
  [k: string]: unknown;
}[];
/**
 * Food service offering
 */
export type OptionName = "Breakfast Basket" | "BBQ Kit";
/**
 * Details of the food provided (e.g. Raw meats + veggies)
 */
export type Description = string;
/**
 * Food and meal services
 */
export type Dining = {
  name?: OptionName;
  contents?: Description;
  [k: string]: unknown;
}[];

export interface BusinessOfferings {
  accommodations?: Lodging;
  equipmentRentals?: Rentals;
  activities?: Activities;
  diningOptions?: Dining;
  [k: string]: unknown;
}`,
  orderJsonSchema: {
    '$schema': 'https://json-schema.org/draft/2020-12/schema#',
    title: 'OrderInput',
    type: 'object',
    properties: {
      accommodation: {
        allOf: [
          { $ref: '#/$defs/Accommodations/items' },
          {
            type: 'object',
            properties: {
              arrivalDate: { type: 'string', title: 'Check-in Date', description: 'Format: YYYY-MM-DD' },
              nights: { type: 'integer', title: 'Nights', description: 'Length of stay' },
            },
          },
        ],
        title: 'Accommodation Booking',
        description: 'Room selection and dates',
      },
      rentalReservations: {
        type: 'array',
        items: {
          allOf: [
            { $ref: '#/$defs/EquipmentRentals/items' },
            {
              type: 'object',
              properties: {
                date: { type: 'string', title: 'Rental Date', description: 'Date required' },
                durationHours: { type: 'integer', title: 'Hours', description: 'Rental duration' },
              },
            },
          ],
        },
        title: 'Equipment Rentals',
        description: 'Reserved gear',
      },
      activityBookings: {
        type: 'array',
        items: {
          allOf: [
            { $ref: '#/$defs/Activities/items' },
            {
              type: 'object',
              properties: {
                participants: { type: 'integer', title: 'Participants', description: 'Number of people' },
              },
            },
          ],
        },
        title: 'Activity Bookings',
        description: 'Classes and tours',
      },
      diningOrders: {
        type: 'array',
        items: {
          allOf: [
            { $ref: '#/$defs/DiningOptions/items' },
            {
              type: 'object',
              properties: {
                deliveryTime: { type: 'string', title: 'Delivery Time', description: 'For baskets/kits' },
              },
            },
          ],
        },
        title: 'Dining Orders',
        description: 'Food kits and baskets',
      },
    },
  }
};