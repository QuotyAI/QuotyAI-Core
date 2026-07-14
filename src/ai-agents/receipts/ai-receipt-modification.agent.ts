import { getLogger } from '@logtape/logtape';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { LangchainInitModelConfigDoc } from '../../collections/byok.collections.js';
import { initChatModel } from 'langchain/chat_models/universal';
import { ReceiptType, ReceiptActionSchema } from '../../schemas/enums.schema.js';
import { z } from 'zod';
import { ReceiptModificationRequestDto, ReceiptDto, ReceiptUpdatesDto } from '../../schemas/businesses/receipt.schema.js';

const ReceiptModificationSchema = z.object({
  action: ReceiptActionSchema,
  updates: z.object({
    type: z.enum([ReceiptType.INCOME, ReceiptType.EXPENSE]).optional(),
    totalAmount: z.object({
      amount: z.number().optional(),
      currency: z.string().optional()
    }),
    items: z.array(z.object({
      name: z.string(),
      price: z.object({
        amount: z.number().optional(),
        currency: z.string().optional()
      }),
      quantity: z.number().optional(),
      categories: z.array(z.string()).optional(),
    })).optional(),
    businessEntityId: z.string().optional(),
  }).optional(),
});

export class AiReceiptModificationAgentService {
  private readonly logger = getLogger(AiReceiptModificationAgentService.name);

  constructor() {
    this.logger.info('AiReceiptModificationAgentService initialized');
  }

  /**
   * Processes natural language modification requests for receipts
   * @param userMessage The user's natural language request
   * @param originalReceipt The original receipt being modified
   * @param llmConfig LLM configuration for the tenant
   * @returns Parsed modification request
   */
  async processModificationRequest(
    userMessage: string,
    originalReceipt: ReceiptDto,
    llmConfig: LangchainInitModelConfigDoc,
    signal?: AbortSignal
  ): Promise<ReceiptModificationRequestDto> {
    this.logger.info(`Processing modification request: "${userMessage}" for receipt ${originalReceipt._id}`);

    try {
      const prompt = this.generateModificationPrompt(originalReceipt);
      this.logger.debug(`Generated prompt with ${prompt.length} characters`);

      const llm = await initChatModel(llmConfig.model, {
        ...llmConfig.additionalConfig,
      });

      const structuredLlm = llm.withStructuredOutput(ReceiptModificationSchema);

      const neededFields = {
        description: originalReceipt.description,
        type: originalReceipt.type || originalReceipt.receiptType,
        totalAmount: originalReceipt.totalAmount,
        items: originalReceipt.items
      };

      const modificationResult = await structuredLlm.invoke([
        new SystemMessage(prompt),
        new HumanMessage({
          content: `User request: "${userMessage}"\n\nOriginal receipt data: ${JSON.stringify(neededFields, null, 2)}`
        })
      ], { signal });

      this.logger.debug(`AI parsed modification: action=${modificationResult.action}, updates=${JSON.stringify(modificationResult.updates)}`);

      // Convert businessEntityId from string to ObjectId if present
      let updates: ReceiptUpdatesDto | undefined;
      if (modificationResult.updates) {
        updates = { ...modificationResult.updates } as unknown as ReceiptUpdatesDto;
      }

      const result: ReceiptModificationRequestDto = {
        action: modificationResult.action,
        receiptId: originalReceipt._id,
        updates,
      };

      this.logger.info(`Successfully processed modification request: ${modificationResult.action} for receipt ${originalReceipt._id}`);
      return result;

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error(`Failed to process modification request "${userMessage}" for receipt ${originalReceipt._id}: ${message} ${stack}`, error as Error);
      throw error;
    }
  }

  private generateModificationPrompt(originalReceipt: ReceiptDto): string {
    return `You are an AI assistant that helps users modify their receipt data through natural language commands.

Your task is to analyze user requests and determine what modification they want to make to a receipt.

RECEIPT MODIFICATION ACTIONS:
- "delete": Remove the receipt entirely
- "update": Modify specific fields of the receipt

SUPPORTED MODIFICATION FIELDS:
- type: Change between "income" and "expense", respect the sign ('+' for income, '-' for expense)
- totalAmount: Update the total amount (Money object with amount and currency)
- items: Modify the list of items (array of objects with name, price with Money object, quantity, categories)

USER REQUEST PATTERNS TO RECOGNIZE:

DELETE REQUESTS:
- "delete this receipt"
- "remove this"
- "cancel this transaction"
- "delete the receipt"
- "remove this entry"

UPDATE REQUESTS:
- "change the amount to $50"
- "update total to 25.99"
- "+25.99" (to replace old totalAmount)
- "-100" (to replace old totalAmount)
- "add item: coffee $5"
- "change type to expense"
- "this should be income"
- "add tax $2.50"
- "remove the coffee item"
- "change store to Walmart"
- "update category to food"

ITEM MODIFICATION:
- "add [item name] [price]"
- "remove [item name]"
- "change [item name] to [new price]"
- "add [quantity] [item name] at [price] each"

TYPE CHANGES:
- "this is an expense" -> type: "expense"
- "this is income" -> type: "income"
- "change to expense" -> type: "expense"
- "mark as income" -> type: "income"

AMOUNT CHANGES:
- "change amount to $25.50" -> totalAmount: {"amount": 25.50, "currency": "USD"}
- "total should be 15.99" -> totalAmount: {"amount": 15.99, "currency": "USD"}
- "update price to 10.00" -> totalAmount: {"amount": 10.00, "currency": "USD"}
- "10.00" -> totalAmount: {"amount": 10.00, "currency": "USD"}

OUTPUT FORMAT:
Return a JSON object with this exact structure:
{
  "action": "delete" | "update",
  "updates": {
    "type": "income" | "expense",
    "totalAmount": {"amount": number, "currency": string},
    "items": [{"name": string, "price": {"amount": number, "currency": string}, "quantity": number, "categories": [string]}]
  }
}

IMPORTANT RULES:
1. For delete actions, the "updates" field should be omitted or empty
2. Only include fields in "updates" that the user explicitly wants to change
3. For item modifications, provide the complete updated items array
4. Maintain existing data for fields not mentioned in the request
5. Parse monetary values correctly (remove $ signs, handle decimals)
6. For adding items, append to existing items array
7. For removing items, filter out the specified item from the array
8. If the request is unclear, prefer "update" action with minimal changes

EXAMPLES:

User: "delete this receipt"
Output: {"action": "delete"}

User: "change amount to $30.50"
Output: {"action": "update", "updates": {"totalAmount": {"amount": 30.50, "currency": "USD"}}}

User: "this should be an expense"
Output: {"action": "update", "updates": {"type": "expense"}}

User: "add coffee $5"
Output: {"action": "update", "updates": {"items": [existing_items..., {"name": "coffee", "price": {"amount": 5.00, "currency": "USD"}, "quantity": 1}]}} 

User: "remove the coffee"
Output: {"action": "update", "updates": {"items": [filtered_items_without_coffee]}}

User: "+$100"
Output: {"action": "update", "updates": {"type": "income", "totalAmount": {"amount": 100.00, "currency": "USD"}}}

PROCESSING STEPS:
1. Analyze the user's natural language request
2. Determine if they want to delete or update
3. Identify which fields they want to modify
4. Parse any new values (prices, item details, etc.)
5. Return the structured modification request`;
  }
}
