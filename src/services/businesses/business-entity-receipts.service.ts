import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId, Collection } from 'mongodb';
import { BusinessEntityReceiptDoc } from '../../collections/businesses.collections.js';
import { TenantDoc } from '../../collections/users-tenants.collections.js';
import { AiOcrReceiptsAgentService } from '../../ai-agents/ocr/ai-ocr-receipts.agent.js';
import { getDateRangeForDay, getDateRangeForMonth, DEFAULT_TIMEZONE } from '../../utils/timezone.util.js';
import { BusinessStorage } from '../../storage/businesses/business-storage.js';
import { BusinessEntitySummary, BusinessEntity } from '../../schemas/businesses/business-entities.schema.js';
import { ReceiptDto } from '../../schemas/businesses/receipt.schema.js';
import { OcrImageRequestDto } from '../../schemas/businesses/ocr.schema.js';
import { CreateReceipt } from '../../schemas/businesses/receipt.schema.js';
import { LlmConfigService } from '../llm-config.service.js';
import { LLMProcessType } from '../../schemas/enums.schema.js';

@injectable()
export class BusinessEntityReceiptsService {
  private readonly logger = getLogger(BusinessEntityReceiptsService.name);
  private readonly ocrReceiptsCollection: Collection<BusinessEntityReceiptDoc>;

  constructor(
    private readonly businessStorage: BusinessStorage,
    private readonly aiOcrReceiptsAgent: AiOcrReceiptsAgentService,
    private readonly llmService: LlmConfigService,
  ) {
    this.logger.info('BusinessEntityReceiptsService initialized');
    this.ocrReceiptsCollection = this.businessStorage.getReceiptsCollectionRaw();
  }

  async createReceipt(tenantId: ObjectId, receiptData: CreateReceipt): Promise<ReceiptDto> {
    this.logger.info(`Creating receipt for tenant: ${tenantId}, businessEntity: ${receiptData.businessEntityId}`);

    try {
      const createdReceipt = await this.businessStorage.createReceipt(tenantId, {
        businessEntityId: receiptData.businessEntityId,
        receiptId: receiptData.receiptId,
        description: receiptData.description,
        type: receiptData.receiptType || receiptData.type || 'expense',
        totalAmount: receiptData.totalAmount || { amount: receiptData.amount || 0, currency: receiptData.currency || 'USD' },
        items: receiptData.items,
        vendorName: receiptData.vendorName,
        receiptDateTime: receiptData.receiptDate,
      });
      this.logger.info(`Successfully created receipt: ${createdReceipt._id}`);
      return createdReceipt;
    } catch (error) {
      this.logger.error(`Failed to create receipt for tenant ${tenantId} {*}`, { error });
      throw error;
    }
  }

  private getActiveReceiptFilter(tenantId: ObjectId) {
    const filter: any = { deletedAt: { $exists: false } };

    if (tenantId) {
      filter.tenantId = tenantId;
    }

    return filter;
  }

  private getIncompleteReceiptFilter() {
    return {
      $or: [
        { totalAmount: { $exists: false } },
        { totalAmount: null },
        { totalAmount: 0 },
        { type: { $exists: false } },
        { type: null },
        { type: '' },
        { items: { $exists: false } },
        { items: null },
        { items: { $size: 0 } }
      ]
    };
  }

  async ocrReceiptsImage(
    request: OcrImageRequestDto,
    tenant: TenantDoc,
    businessEntityId: ObjectId,
    chatwootMessageId?: number,
    chatwootConversationId?: number,
    signal?: AbortSignal
  ): Promise<ReceiptDto[]> {
    this.logger.info(`Processing bill image for tenant: ${tenant._id}`);
    const result: ReceiptDto[] = [];

    try {
      const llmConfig = await this.llmService.resolve({
        processType: LLMProcessType.MANAGEMENT_AGENT,
        tenantId: tenant._id,
        context: {
          businessEntityId,
        },
      });
      const businessEntity = await this.businessStorage.getBusinessEntityById(tenant._id, businessEntityId);
      if (businessEntity === null)
        throw new Error(`Business entity ID=${businessEntityId} for tenantId=${tenant._id} not found`);

      const receipts = await this.aiOcrReceiptsAgent.extractReceiptsFromImage(request, llmConfig, tenant, businessEntity, signal);
      for (const createdReceipt of receipts) {
        if (chatwootMessageId !== undefined) {
          createdReceipt.chatwootMessageId = chatwootMessageId;
        }
        if (chatwootConversationId !== undefined) {
          createdReceipt.chatwootConversationId = chatwootConversationId;
        }
        const insertionResult = await this.ocrReceiptsCollection.insertOne(createdReceipt);
        result.push(createdReceipt);
      }
    } catch (error) {
      this.logger.error(`Failed to process bill image for tenant ${tenant._id}, businessEntity ${businessEntityId} {*}`, { error });
      throw error;
    }
    return result;
  }

  async ocrReceiptsText(
    text: string,
    tenant: TenantDoc,
    businessEntityId: ObjectId,
    chatwootMessageId?: number,
    chatwootConversationId?: number,
    signal?: AbortSignal
  ): Promise<ReceiptDto[]> {
    this.logger.info(`Processing bill text for tenant: ${tenant._id}`);
    const result: ReceiptDto[] = [];

    try {
      const llmConfig = await this.llmService.resolve({
        processType: LLMProcessType.MANAGEMENT_AGENT,
        tenantId: tenant._id,
        context: {
          businessEntityId,
        },
      });
      const businessEntity = await this.businessStorage.getBusinessEntityById(tenant._id, businessEntityId);
      if (businessEntity === null)
        throw new Error(`Business entity ID=${businessEntityId} for tenantId=${tenant._id} not found`);

      const receipts = await this.aiOcrReceiptsAgent.extractReceiptsFromText(text, llmConfig, tenant, businessEntity, signal);
      for (const createdReceipt of receipts) {
        if (chatwootMessageId !== undefined) {
          createdReceipt.chatwootMessageId = chatwootMessageId;
        }
        if (chatwootConversationId !== undefined) {
          createdReceipt.chatwootConversationId = chatwootConversationId;
        }
        const insertionResult = await this.ocrReceiptsCollection.insertOne(createdReceipt);
        result.push(createdReceipt);
      }
    } catch (error) {
      this.logger.error(`Failed to process bill text for tenant ${tenant._id}, businessEntity ${businessEntityId}, text length ${text.length} {*}`, { error });
      throw error;
    }
    return result;
  }

  async getReceiptById(tenantId: ObjectId, receiptId: ObjectId): Promise<ReceiptDto | null> {
    this.logger.info(`Finding OCR receipt: ${receiptId} for tenant: ${tenantId}`);

    try {
      const receipt = await this.businessStorage.getReceiptById(tenantId, receiptId);

      if (!receipt) {
        this.logger.warn(`OCR receipt not found: ${receiptId} for tenant: ${tenantId}`);
        return null;
      }

      this.logger.info(`Successfully found OCR receipt: ${receiptId}`);
      return receipt;
    } catch (error) {
      this.logger.error(`Failed to find OCR receipt ${receiptId} for tenant ${tenantId} {*}`, { error });
      throw error;
    }
  }

  async findReceiptByChatwootMessageId(tenantId: ObjectId, chatwootMessageId: number): Promise<ReceiptDto | null> {
    this.logger.info(`Finding OCR receipt by chatwoot message ID: ${chatwootMessageId} for tenant: ${tenantId}`);

    try {
      const receipt = await this.businessStorage.findReceiptByChatwootMessageId(tenantId, chatwootMessageId);

      if (!receipt) {
        this.logger.warn(`OCR receipt not found for chatwoot message ID: ${chatwootMessageId} for tenant: ${tenantId}`);
        return null;
      }

      this.logger.info(`Successfully found OCR receipt by chatwoot message ID: ${chatwootMessageId}`);
      return receipt;
    } catch (error) {
      this.logger.error(`Failed to find OCR receipt by chatwoot message ID ${chatwootMessageId} for tenant ${tenantId} {*}`, { error });
      throw error;
    }
  }

  async getOcrReceiptsByTenant(
    tenantId: ObjectId,
    limit: number = 50,
    skip: number = 0,
  ): Promise<ReceiptDto[]> {
    this.logger.info(`Finding OCR receipts for tenant: ${tenantId} (limit: ${limit}, skip: ${skip})`);

    try {
      const receipts = await this.businessStorage.getReceiptsByTenant(tenantId, limit, skip);

      this.logger.info(`Successfully retrieved ${receipts.length} OCR receipts for tenant: ${tenantId}`);

      return receipts;
    } catch (error) {
      this.logger.error(`Failed to find OCR receipts for tenant ${tenantId} (limit: ${limit}, skip: ${skip}) {*}`, { error });
      throw error;
    }
  }

  async getOcrReceiptsByBusinessEntity(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    limit: number = 50
  ): Promise<ReceiptDto[]> {
    this.logger.info(`Finding OCR receipts for business entity: ${businessEntityId} in tenant: ${tenantId}`);

    try {
      const receipts = await this.businessStorage.getReceiptsByBusinessEntity(tenantId, businessEntityId, limit);

      this.logger.info(`Successfully retrieved ${receipts.length} OCR receipts for business entity: ${businessEntityId}`);

      return receipts;
    } catch (error) {
      this.logger.error(`Failed to find OCR receipts for business entity ${businessEntityId} in tenant ${tenantId} {*}`, { error });
      throw error;
    }
  }

  async updateOcrReceipt(
    tenantId: ObjectId,
    receiptId: ObjectId,
    updateData: Partial<Pick<BusinessEntityReceiptDoc, 'type' | 'totalAmount' | 'items' | 'incompleteRemindersCount' | 'incompleteReminderSentAt'>>
  ): Promise<ReceiptDto | null> {
    this.logger.info(`Updating OCR receipt: ${receiptId} for tenant: ${tenantId}`);

    try {
      const result = await this.businessStorage.updateReceipt(tenantId, receiptId, updateData);

      if (!result) {
        this.logger.warn(`OCR receipt not found for update: ${receiptId} for tenant: ${tenantId}`);
        return null;
      }

      this.logger.info(`Successfully updated OCR receipt: ${receiptId}. Result incompleteRemindersCount: ${result.incompleteRemindersCount}`);
      return result;
    } catch (error) {
      this.logger.error(`Failed to update OCR receipt ${receiptId} for tenant ${tenantId} {*}`, { error });
      throw error;
    }
  }

  async deleteOcrReceipt(tenantId: ObjectId, receiptId: ObjectId): Promise<boolean> {
    this.logger.info(`Soft deleting OCR receipt: ${receiptId} for tenant: ${tenantId}`);

    try {
      const deleted = await this.businessStorage.deleteReceipt(tenantId, receiptId);

      if (deleted) {
        this.logger.info(`Successfully soft deleted OCR receipt: ${receiptId}`);
      } else {
        this.logger.warn(`OCR receipt not found for deletion: ${receiptId} for tenant: ${tenantId}`);
      }

      return deleted;
    } catch (error) {
      this.logger.error(`Failed to soft delete OCR receipt ${receiptId} for tenant ${tenantId} {*}`, { error });
      throw error;
    }
  }

  async deleteAllOcrReceiptsByBusinessEntity(tenantId: ObjectId, businessEntityId: string): Promise<number> {
    this.logger.info(`Soft deleting all OCR receipts for business entity: ${businessEntityId} in tenant: ${tenantId}`);

    try {
      const modifiedCount = await this.businessStorage.deleteAllReceiptsByBusinessEntity(tenantId, businessEntityId);

      this.logger.info(`Successfully soft deleted ${modifiedCount} OCR receipts for business entity: ${businessEntityId}`);
      return modifiedCount;
    } catch (error) {
      this.logger.error(`Failed to soft delete OCR receipts for business entity ${businessEntityId} in tenant ${tenantId} {*}`, { error });
      throw error;
    }
  }

  async checkForDuplicateReceipt(tenantId: ObjectId, receiptId: string): Promise<BusinessEntityReceiptDoc | null> {
    throw new Error("Not implemented yet");
  }

  async generateDailySummary(tenantId: ObjectId, date: Date, timezone: string = DEFAULT_TIMEZONE): Promise<{
    totalIncome: number;
    totalExpenses: number;
    receiptCount: number;
    currencies: Array<{
      currency: string;
      totalIncome: number;
      totalExpenses: number;
    }>;
  }> {
    // Get date range for the day in the specified timezone
    const { startOfDay, endOfDay } = getDateRangeForDay(date, timezone);

    const filter = {
      tenantId: new ObjectId(tenantId),
      createdAt: {
        $gte: startOfDay,
        $lte: endOfDay
      },
      deletedAt: { $exists: false }
    };

    // Aggregate by currency
    const currencyStats = await this.ocrReceiptsCollection
      .aggregate([
        { $match: filter },
        {
          $group: {
            _id: '$totalAmount.currency',
            totalIncome: {
              $sum: {
                $cond: [{ $eq: ['$type', 'income'] }, '$totalAmount.amount', 0]
              }
            },
            totalExpenses: {
              $sum: {
                $cond: [{ $eq: ['$type', 'expense'] }, '$totalAmount.amount', 0]
              }
            },
            count: { $sum: 1 }
          }
        }
      ])
      .toArray();

    // Also get total count
    const totalCount = await this.ocrReceiptsCollection.countDocuments(filter);

    if (currencyStats.length === 0) {
      return {
        totalIncome: 0,
        totalExpenses: 0,
        receiptCount: 0,
        currencies: []
      };
    }

    // Calculate totals (only meaningful if there's a single currency, but kept for backward compatibility)
    const firstCurrency = currencyStats[0];

    return {
      totalIncome: firstCurrency.totalIncome || 0,
      totalExpenses: firstCurrency.totalExpenses || 0,
      receiptCount: totalCount,
      currencies: currencyStats.map(stat => ({
        currency: stat._id || 'USD',
        totalIncome: stat.totalIncome || 0,
        totalExpenses: stat.totalExpenses || 0
      }))
    };
  }

  async generateMonthlySummary(tenantId: ObjectId, date: Date, timezone: string = DEFAULT_TIMEZONE): Promise<{
    totalIncome: number;
    totalExpenses: number;
    receiptCount: number;
    currencies: Array<{
      currency: string;
      totalIncome: number;
      totalExpenses: number;
    }>;
  }> {
    // Get date range for the month in the specified timezone
    const { startOfMonth, endOfMonth } = getDateRangeForMonth(date, timezone);

    const filter = {
      tenantId: new ObjectId(tenantId),
      createdAt: {
        $gte: startOfMonth,
        $lte: endOfMonth
      },
      deletedAt: { $exists: false }
    };

    // Aggregate by currency
    const currencyStats = await this.ocrReceiptsCollection
      .aggregate([
        { $match: filter },
        {
          $group: {
            _id: '$totalAmount.currency',
            totalIncome: {
              $sum: {
                $cond: [{ $eq: ['$type', 'income'] }, '$totalAmount.amount', 0]
              }
            },
            totalExpenses: {
              $sum: {
                $cond: [{ $eq: ['$type', 'expense'] }, '$totalAmount.amount', 0]
              }
            },
            count: { $sum: 1 }
          }
        }
      ])
      .toArray();

    // Also get total count
    const totalCount = await this.ocrReceiptsCollection.countDocuments(filter);

    if (currencyStats.length === 0) {
      return {
        totalIncome: 0,
        totalExpenses: 0,
        receiptCount: 0,
        currencies: []
      };
    }

    // Calculate totals (only meaningful if there's a single currency, but kept for backward compatibility)
    const firstCurrency = currencyStats[0];

    return {
      totalIncome: firstCurrency.totalIncome || 0,
      totalExpenses: firstCurrency.totalExpenses || 0,
      receiptCount: totalCount,
      currencies: currencyStats.map(stat => ({
        currency: stat._id || 'USD',
        totalIncome: stat.totalIncome || 0,
        totalExpenses: stat.totalExpenses || 0
      }))
    };
  }

  async generateMonthlyCategoriesSummary(tenantId: ObjectId, date: Date, timezone: string = DEFAULT_TIMEZONE): Promise<{
    categories: Array<{
      category: string;
      currency: string;
      income: number;
      expenses: number;
      net: number;
    }>;
  }> {
    // Get date range for the month in the specified timezone
    const { startOfMonth, endOfMonth } = getDateRangeForMonth(date, timezone);

    const filter = {
      tenantId,
      createdAt: {
        $gte: startOfMonth,
        $lte: endOfMonth
      },
      deletedAt: { $exists: false }
    };

    const stats = await this.ocrReceiptsCollection
      .aggregate([
        { $match: filter },
        { $unwind: '$items' },
        { $unwind: '$items.categories' },
        {
          $group: {
            _id: {
              category: '$items.categories',
              currency: '$items.price.currency',
              type: '$type'
            },
            totalAmount: { $sum: '$items.price.amount' }
          }
        },
        {
          $group: {
            _id: {
              category: '$_id.category',
              currency: '$_id.currency'
            },
            income: {
              $sum: {
                $cond: [{ $eq: ['$_id.type', 'income'] }, '$totalAmount', 0]
              }
            },
            expenses: {
              $sum: {
                $cond: [{ $eq: ['$_id.type', 'expense'] }, '$totalAmount', 0]
              }
            }
          }
        },
        {
          $project: {
            category: '$_id.category',
            currency: '$_id.currency',
            income: 1,
            expenses: 1,
            net: { $subtract: ['$income', '$expenses'] }
          }
        },
        { $sort: { category: 1, currency: 1 } }
      ])
      .toArray();

    return {
      categories: stats.map(stat => ({
        category: stat.category,
        currency: stat.currency || 'USD',
        income: stat.income,
        expenses: stat.expenses,
        net: stat.net
      }))
    };
  }

  async getBusinessEntitiesSummaries(tenantId: ObjectId, date: string, timezone: string = DEFAULT_TIMEZONE, businessEntities: BusinessEntity[]): Promise<BusinessEntitySummary[]> {
    this.logger.info(`Generating daily summaries for all business entities for tenant: ${tenantId} on date: ${date}`);

    try {
      const dateObj = new Date(date);
      const { startOfDay, endOfDay } = getDateRangeForDay(dateObj, timezone);

      const filter = {
        tenantId,
        createdAt: {
          $gte: startOfDay,
          $lte: endOfDay
        },
        deletedAt: { $exists: false }
      };

      // Aggregate receipts by business entity and currency
      const aggregationResult = await this.ocrReceiptsCollection
        .aggregate([
          { $match: filter },
          {
            $group: {
              _id: {
                businessEntityId: '$businessEntityId',
                currency: '$totalAmount.currency'
              },
              totalIncome: {
                $sum: {
                  $cond: [{ $eq: ['$type', 'income'] }, '$totalAmount.amount', 0]
                }
              },
              totalExpenses: {
                $sum: {
                  $cond: [{ $eq: ['$type', 'expense'] }, '$totalAmount.amount', 0]
                }
              },
              count: { $sum: 1 }
            }
          },
          {
            $group: {
              _id: '$_id.businessEntityId',
              todayReceiptsCount: { $sum: '$count' },
              currencies: {
                $push: {
                  currency: '$_id.currency',
                  totalIncome: '$totalIncome',
                  totalExpenses: '$totalExpenses'
                }
              }
            }
          }
        ])
        .toArray();

      // Create a map for quick lookup
      const summaryMap = new Map<string, any>();
      aggregationResult.forEach(result => {
        summaryMap.set(result._id.toString(), {
          todayReceiptsCount: result.todayReceiptsCount || 0,
          currencies: result.currencies || []
        });
      });

      // Combine business entities with their summaries
      const results: BusinessEntitySummary[] = businessEntities.map(businessEntity => {
        const summary = summaryMap.get(businessEntity._id?.toString() ?? '') || {
          todayReceiptsCount: 0,
          currencies: []
        };

        return {
          businessEntity,
          ...summary
        };
      });

      this.logger.info(`Successfully generated daily summaries for ${results.length} business entities for tenant: ${tenantId}`);
      return results;
    } catch (error) {
      this.logger.error(`Failed to generate daily summaries for business entities for tenant ${tenantId} {*}`, { error });
      throw error;
    }
  }

  async getIncompleteReceipts(tenantId: ObjectId, limit: number = 20): Promise<ReceiptDto[]> {
    this.logger.info(`Finding incomplete receipts for tenant: ${tenantId} (limit: ${limit})`);

    try {
      const filter = {
        $and: [
          this.getActiveReceiptFilter(tenantId),
          this.getIncompleteReceiptFilter()
        ]
      };

      const receipts = await this.ocrReceiptsCollection
        .find(filter)
        .sort({ createdAt: -1 })
        .limit(limit)
        .toArray();

      this.logger.info(`Successfully retrieved ${receipts.length} incomplete receipts for tenant: ${tenantId}`);

      return receipts;
    } catch (error) {
      this.logger.error(`Failed to find incomplete receipts for tenant ${tenantId} (limit: ${limit}) {*}`, { error });
      throw error;
    }
  }

  async getIncompleteReceiptsNeedingReminders(
    tenantId: ObjectId,
    olderThan: Date,
    maxReminders: number = 2,
    minTimeBetweenReminders: Date,
    limit: number = 100
  ): Promise<ReceiptDto[]> {
    //this.logger.info(`Finding incomplete receipts needing reminders for tenant: ${tenantId} (older than: ${olderThan}, max reminders: ${maxReminders})`);

    try {
      const baseFilter = this.getActiveReceiptFilter(tenantId);

      // Reminder criteria filter
      const reminderFilter = {
        createdAt: { $lt: olderThan },
        $and: [
          {
            $or: [
              { incompleteRemindersCount: { $exists: false } },
              { incompleteRemindersCount: null },
              { incompleteRemindersCount: { $lt: maxReminders } }
            ]
          },
          {
            $or: [
              { incompleteReminderSentAt: { $exists: false } },
              { incompleteReminderSentAt: null },
              { incompleteReminderSentAt: { $lt: minTimeBetweenReminders } }
            ]
          }
        ],
        chatwootConversationId: { $exists: true, $ne: null }
      };

      // Combine all filters using $and to avoid overwriting operators like $or
      const filter = {
        $and: [
          baseFilter,
          this.getIncompleteReceiptFilter(),
          reminderFilter
        ]
      };

      const receipts = await this.ocrReceiptsCollection
        .find(filter)
        .sort({ createdAt: -1 })
        .limit(limit)
        .toArray();

      if (receipts.length > 0) {
        this.logger.info(`Successfully retrieved ${receipts.length} incomplete receipts needing reminders for tenant: ${tenantId}`);
      }

      return receipts;
    } catch (error) {
      this.logger.error(`Failed to find incomplete receipts needing reminders for tenant ${tenantId} {*}`, { error });
      throw error;
    }
  }
}
