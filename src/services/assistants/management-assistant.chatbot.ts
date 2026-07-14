import { injectable } from 'tsyringe';
import { ChatwootWebhookPayload } from '../../chatwoot/chatwoot-webhook.dto.js';
import { ExternalChatwootInboxBridge } from '../../schemas/omnichannel/chatwoot.schema.js';
import { ManagementBusinessAssistant } from '../../schemas/assistants/management-assistants.schema.js';
import { ReceiptDto, ReceiptModificationRequestDto } from '../../schemas/businesses/receipt.schema.js';
import { LLMProcessType, ReceiptType } from '../../schemas/enums.schema.js';
import { AiReceiptModificationAgentService } from '../../ai-agents/receipts/ai-receipt-modification.agent.js';
import { ChatwootAttachmentsService } from '../omnichannel/chatwoot/chatwoot-attachments.service.js';
import { ChatwootInboxBridgeService } from '../omnichannel/chatwoot/chatwoot-inbox-bridge.service.js';
import { BusinessStorage } from '../../storage/businesses/business-storage.js';
import { BusinessEntityReceiptsService } from '../businesses/business-entity-receipts.service.js';
import { TenantStorage } from '../../storage/tenant-storage.js';
import { I18nService } from '../i18n.service.js';
import { LlmConfigService } from '../../services/llm-config.service.js';
import { formatDateInTimezone, DEFAULT_TIMEZONE } from '../../utils/timezone.util.js';
import { ManagementAssistantStorage } from '../../storage/assistants/management-assistant-storage.js';
import { ManagementBusinessAssistantSchema } from '../../schemas/assistants/management-assistants.schema.js';
import { ChatwootMessageService } from '../omnichannel/chatwoot/chatwoot-message.service.js';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { LLMAgentId } from '../../schemas/enums.schema.js';

@injectable()
export class ManagementBusinessAssistantChatbot {
  private readonly logger = getLogger(ManagementBusinessAssistantChatbot.name);

  // Command constants
  private readonly COMMANDS = {
    TODAY: '/today',
    RESET: '/reset',
    CATEGORIES: '/categories',
    FIX: '/fix',
    HELP: '/help',
  } as const;

  constructor(
    private readonly businessStorage: BusinessStorage,
    private readonly businessEntityReceiptsService: BusinessEntityReceiptsService,
    private readonly aiReceiptModificationAgentService: AiReceiptModificationAgentService,
    private readonly tenantStorage: TenantStorage,
    private readonly attachmentsService: ChatwootAttachmentsService,
    private readonly chatwootInboxBridgeService: ChatwootInboxBridgeService,
    private readonly llmService: LlmConfigService,
    private readonly i18n: I18nService,
    private readonly managementAssistantStorage: ManagementAssistantStorage,
    private readonly chatwootMessageService: ChatwootMessageService
  ) { }

  async handleChatwootMessage(tenantId: ObjectId, payload: ChatwootWebhookPayload, chatwootInboxBridge: ExternalChatwootInboxBridge, context: { signal: AbortSignal, markAsStateChanging: () => void }): Promise<void> {

    // Only process customer messages (not agent messages)            
    if (
      payload.sender_type?.toLowerCase() === 'agent' || 
      payload.sender_type?.toLowerCase() === 'agent_bot' || 
      payload.sender?.type?.toLowerCase() === 'agent' || 
      payload.sender?.type?.toLowerCase() === 'agent_bot' ) {
      this.logger.info(`Skipping non-customer message: ${payload.id}`);
      return;
    }    
    
    this.validateInputs(tenantId, payload, chatwootInboxBridge);

    // Get the assistant configuration
    const assistantDoc = await this.managementAssistantStorage.findManagementAssistantById(new ObjectId(chatwootInboxBridge.assistantId!.toString()));
    if (!assistantDoc || assistantDoc.tenantId.toString() !== tenantId.toString()) {
      throw new Error('Accountant assistant not found or missing receipt scanner configuration');
    }
    const assistant = ManagementBusinessAssistantSchema.parse(assistantDoc);
    const lang = assistant.preferredLanguageCode || 'en';

    if (context.signal.aborted) return;

    // Check if message is a reply to another message
    if (payload.content_attributes?.in_reply_to) {
      this.logger.info(`Detected reply message to ${payload.content_attributes.in_reply_to}`);
      context.markAsStateChanging();
      await this.handleReplyMessage(tenantId, payload, chatwootInboxBridge, assistant, lang, context);
      return;
    }

    // Check if message is a command
    const trimmedContent = payload.content?.trim();
    if (trimmedContent === this.COMMANDS.TODAY) {
      await this.handleTodaySummaryMessage(tenantId, payload, chatwootInboxBridge, assistant, lang);
    } else if (trimmedContent === this.COMMANDS.RESET) {
      context.markAsStateChanging();
      await this.handleResetMessage(tenantId, payload, chatwootInboxBridge, assistant, lang);
    } else if (trimmedContent === this.COMMANDS.CATEGORIES) {
      await this.handleCategoriesMessage(tenantId, payload, chatwootInboxBridge, assistant, lang);
    } else if (trimmedContent === this.COMMANDS.FIX) {
      await this.handleFixMessage(tenantId, payload, chatwootInboxBridge, assistant, lang);
    } else if (trimmedContent === this.COMMANDS.HELP) {
      await this.handleHelpMessage(payload, chatwootInboxBridge, lang);
    } else if (payload.attachments && payload.attachments.length > 0) {
      context.markAsStateChanging();
      await this.handleAttachedReceiptImagesMessage(payload, assistant, chatwootInboxBridge, lang, context);
    } else if (payload.content && payload.content.trim()) {
      context.markAsStateChanging();
      await this.handleTextReceiptMessage(payload, assistant, chatwootInboxBridge, lang, context);
    } else {
      const message = this.i18n.t('assistant.CANNOT_HANDLE_MESSAGE', { lang });
      this.logger.info(`Sending message in ${lang}: ${message}`);
      await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation?.id, message);
    }
  }

  private validateInputs(tenantId: ObjectId, payload: ChatwootWebhookPayload, chatwootInboxBridge: ExternalChatwootInboxBridge): void {
    if (!tenantId || typeof tenantId !== 'string') {
      throw new Error('Invalid tenant ID');
    }
    if (!payload || typeof payload !== 'object') {
      throw new Error('Invalid payload');
    }
    if (!payload.conversation || !payload.conversation.id) {
      throw new Error('Invalid conversation in payload');
    }
    if (!chatwootInboxBridge || typeof chatwootInboxBridge !== 'object') {
      throw new Error('Invalid chatwoot bot configuration');
    }
    if (!chatwootInboxBridge.assistantId) {
      throw new Error('Chatwoot inbox missing assistant ID');
    }
  }

  /**
   * Gets the appropriate timezone for a business entity
   * Priority: BusinessEntity timezone -> Tenant timezone -> UTC
   */
  private async getTimezoneForStore(businessEntityId: ObjectId, tenantId: ObjectId): Promise<string> {
    try {
      // Get business entity timezone
      const businessEntity = await this.businessStorage.getBusinessEntityById(tenantId, businessEntityId);
      if (businessEntity?.timezone) {
        return businessEntity.timezone;
      }

      // Fallback to tenant timezone
      const tenant = await this.tenantStorage.getTenantById(tenantId);
      if (tenant?.preferredTimezone) {
        return tenant.preferredTimezone;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to get timezone for store ${businessEntityId}: ${message}`);
    }

    // Default to UTC
    return DEFAULT_TIMEZONE;
  }

  /**
   * Formats a currency amount with the currency code
   * Handles zero-decimal currencies (VND, JPY, KRW) appropriately
   */
  private formatCurrency(amount: number, currency?: string): string {
    const currencyCode = currency || 'USD';

    // Currencies that don't use decimal places
    const zeroDecimalCurrencies = ['VND', 'JPY', 'KRW', 'CLP', 'PYG', 'UGX', 'VUV', 'XAF', 'XOF', 'XPF'];

    if (zeroDecimalCurrencies.includes(currencyCode.toUpperCase())) {
      return `${Math.round(amount).toLocaleString('en-US')} ${currencyCode}`;
    }

    return `${amount.toFixed(2)} ${currencyCode}`;
  }

  private async handleTodaySummaryMessage(tenantId: ObjectId, payload: ChatwootWebhookPayload, chatwootInboxBridge: ExternalChatwootInboxBridge, assistant: ManagementBusinessAssistant, lang: string): Promise<void> {
    try {
      const timezone = await this.getTimezoneForStore(assistant.businessEntityId, tenantId);
      const today = new Date();
      const summary = await this.businessEntityReceiptsService.generateDailySummary(tenantId, today, timezone);

      const formattedDate = formatDateInTimezone(today, timezone, lang === 'vi' ? 'vi-VN' : 'en-US');
      let message = this.i18n.t('assistant.TODAY_SUMMARY_TITLE', { lang, args: { date: formattedDate } });
      message += this.i18n.t('assistant.RECEIPTS_PROCESSED', { lang, args: { count: summary.receiptCount } });

      // Display totals grouped by currency
      if (summary.currencies.length === 0) {
        message += this.i18n.t('assistant.NO_TRANSACTIONS', { lang });
      } else {
        for (const currencyTotal of summary.currencies) {
          message += '\n' + this.i18n.t('assistant.CURRENCY_TOTAL', {
            lang,
            args: {
              currency: currencyTotal.currency,
              income: this.formatCurrency(currencyTotal.totalIncome, currencyTotal.currency),
              expenses: this.formatCurrency(currencyTotal.totalExpenses, currencyTotal.currency),
              net: this.formatCurrency(currencyTotal.totalIncome - currencyTotal.totalExpenses, currencyTotal.currency)
            }
          });
        }
      }

      await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, message);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error(`Failed to generate today's summary: ${errMsg}`, stack);
      const msg = this.i18n.t('assistant.SUMMARY_ERROR', { lang });
      await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, msg);
    }
  }

  private async handleResetMessage(tenantId: ObjectId, payload: ChatwootWebhookPayload, chatwootInboxBridge: ExternalChatwootInboxBridge, assistant: ManagementBusinessAssistant, lang: string): Promise<void> {
    try {
      const deletedCount = await this.businessEntityReceiptsService.deleteAllOcrReceiptsByBusinessEntity(tenantId, assistant.businessEntityId.toString());

      let message = this.i18n.t('assistant.RESET_COMPLETE_TITLE', { lang });
      message += this.i18n.t('assistant.DELETED_RECEIPTS', { lang, args: { count: deletedCount } });
      message += this.i18n.t('assistant.STORE_LOCATION', { lang, args: { id: assistant.businessEntityId } });
      message += this.i18n.t('assistant.RESET_MESSAGE', { lang });

      await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, message);
    } catch (error) {
      const errMessage = error instanceof Error ? error.message : String(error);
      const errStack = error as Error;
      
      this.logger.error(`Failed to reset receipts: ${errMessage}`, errStack);
      const message = this.i18n.t('assistant.RESET_ERROR', { lang });
      await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, message);
    }
  }

  private async handleCategoriesMessage(tenantId: ObjectId, payload: ChatwootWebhookPayload, chatwootInboxBridge: ExternalChatwootInboxBridge, assistant: ManagementBusinessAssistant, lang: string): Promise<void> {
    try {
      const timezone = await this.getTimezoneForStore(assistant.businessEntityId, tenantId);
      const today = new Date();
      const categoriesSummary = await this.businessEntityReceiptsService.generateMonthlyCategoriesSummary(tenantId, today, timezone);

      let message = this.i18n.t('assistant.CATEGORIES_TITLE', { lang });

      if (categoriesSummary.categories.length === 0) {
        message += this.i18n.t('assistant.NO_CATEGORIES', { lang });
      } else {
        // Group by category for display
        const categoriesMap = new Map<string, Array<{ currency: string; income: number; expenses: number; net: number }>>();

        for (const item of categoriesSummary.categories) {
          let entries = categoriesMap.get(item.category);
          if (!entries) {
            entries = [];
            categoriesMap.set(item.category, entries);
          }
          entries.push({
            currency: item.currency,
            income: item.income,
            expenses: item.expenses,
            net: item.net
          });
        }

        // Display each category with its currencies
        for (const [category, currencyData] of categoriesMap) {
          message += '\n\n' + this.i18n.t('assistant.CATEGORY_NAME', { lang, args: { category } });
          for (const data of currencyData) {
            message += '\n  ' + this.i18n.t('assistant.CATEGORY_CURRENCY_ITEM', {
              lang,
              args: {
                currency: data.currency,
                income: this.formatCurrency(data.income, data.currency),
                expenses: this.formatCurrency(data.expenses, data.currency),
                net: this.formatCurrency(data.net, data.currency)
              }
            });
          }
        }
      }

      await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, message);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error(`Failed to generate categories summary: ${errMsg}`, stack);
      const msg = this.i18n.t('assistant.CATEGORIES_ERROR', { lang });
      await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, msg);
    }
  }

  private async handleHelpMessage(payload: ChatwootWebhookPayload, chatwootInboxBridge: ExternalChatwootInboxBridge, lang: string): Promise<void> {
    const message = this.i18n.t('assistant.HELP_TITLE', { lang }) + this.i18n.t('assistant.HELP_COMMANDS', { lang });
    await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, message);
  }

  private async handleFixMessage(tenantId: ObjectId, payload: ChatwootWebhookPayload, chatwootInboxBridge: ExternalChatwootInboxBridge, assistant: ManagementBusinessAssistant, lang: string): Promise<void> {
    try {
      const timezone = await this.getTimezoneForStore(assistant.businessEntityId, tenantId);

      const incompleteReceipts = await this.businessEntityReceiptsService.getIncompleteReceipts(tenantId);

      let message = this.i18n.t('assistant.FIX_TITLE', { lang });

      if (incompleteReceipts.length === 0) {
        message += this.i18n.t('assistant.FIX_NO_ISSUES', { lang });
      } else {
        for (const receipt of incompleteReceipts) {
          const issues: string[] = [];
          if (!receipt.totalAmount?.amount || receipt.totalAmount?.amount === 0) {
            issues.push(this.i18n.t('assistant.MISSING_TOTAL_AMOUNT', { lang }));
          }
          if (!receipt.type) {
            issues.push(this.i18n.t('assistant.MISSING_TYPE', { lang }));
          }

          const itemsText = receipt.items && receipt.items.length > 0
            ? receipt.items.map(item => `${item.name} (${this.formatCurrency(item.price?.amount || 0, item.price?.currency)})`).join(', ')
            : this.i18n.t('assistant.NO_ITEMS_FOUND', { lang });

          const formattedDate = formatDateInTimezone(receipt.createdAt, timezone, lang === 'vi' ? 'vi-VN' : 'en-US');
          message += this.i18n.t('assistant.FIX_RECEIPT_ITEM', {
            lang,
            args: {
              id: receipt._id,
              date: formattedDate,
              issues: issues.join(', '),
              items: itemsText
            }
          });
        }
      }

      await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, message);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error(`Failed to retrieve incomplete receipts: ${errMsg}`, stack);
      const msg = this.i18n.t('assistant.FIX_ERROR', { lang });
      await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, msg);
    }
  }

  private async handleAttachedReceiptImagesMessage(payload: ChatwootWebhookPayload, assistant: ManagementBusinessAssistant, chatwootInboxBridge: ExternalChatwootInboxBridge, lang: string, context: { signal: AbortSignal }): Promise<void> {
    if (!payload.attachments) return;

    const tenant = await this.tenantStorage.getTenantById(assistant.tenantId!);
    this.logger.info(`Processing ${payload.attachments.length} attachments`);
    const processedReceipts: ReceiptDto[] = [];

    let hasProcessingError = false;
    for (let i = 0; i < payload.attachments.length; i++) {
      if (context.signal.aborted) return;

      const attachment = payload.attachments[i];
      this.logger.info(`Processing attachment ${i + 1}/${payload.attachments.length} - ID: ${attachment.id}, Type: ${attachment.file_type}, Size: ${attachment.file_size || 'unknown'}`);

      if (!attachment.file_type?.startsWith('image')) {
        this.logger.warn(`Skipping non-image attachment ${attachment.id}: ${attachment.file_type}`);
        continue;
      }

      try {
        const ocrImageRequest = await this.attachmentsService.toOcrImageRequest(attachment);
        const createdReceiptDtos = await this.businessEntityReceiptsService.ocrReceiptsImage(ocrImageRequest, tenant!, assistant.businessEntityId, payload.id, payload.conversation.id);
        processedReceipts.push(...createdReceiptDtos);
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        const stack = error as Error;
        this.logger.error(`Failed to process attachment ${attachment.id}: ${errMsg}`, stack);
        const errorMessage = this.i18n.t('assistant.OCR_ERROR', { lang });
        await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, errorMessage);
        hasProcessingError = true;
      }
    }

    if (context.signal.aborted) return;

    this.logger.info(`Processed ${processedReceipts.length} receipts from attachments`);
    await this.processReceiptsAndSendMessages(processedReceipts, assistant, chatwootInboxBridge, payload.conversation.id, lang, payload.attachments.length, hasProcessingError);
  }

  private async handleTextReceiptMessage(payload: ChatwootWebhookPayload, assistant: ManagementBusinessAssistant, chatwootInboxBridge: ExternalChatwootInboxBridge, lang: string, context: { signal: AbortSignal }): Promise<void> {
    if (!payload.content) return;

    const tenant = await this.tenantStorage.getTenantById(assistant.tenantId!);
    this.logger.info(`Processing text message for receipt extraction`);
    const processedReceipts: ReceiptDto[] = [];

    let hasProcessingError = false;
    try {
      const createdReceiptDtos = await this.businessEntityReceiptsService.ocrReceiptsText(payload.content.trim(), tenant!, assistant.businessEntityId, payload.id, payload.conversation.id, context.signal);
      processedReceipts.push(...createdReceiptDtos);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error(`Failed to process text receipt: ${errMsg}`, stack);
      const errorMessage = this.i18n.t('assistant.OCR_ERROR', { lang });
      await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, errorMessage);
      hasProcessingError = true;
    }

    this.logger.info(`Processed ${processedReceipts.length} receipts from text`);
    await this.processReceiptsAndSendMessages(processedReceipts, assistant, chatwootInboxBridge, payload.conversation.id, lang, 1, hasProcessingError);
  }

  private async handleReplyMessage(
    tenantId: ObjectId,
    payload: ChatwootWebhookPayload,
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    assistant: ManagementBusinessAssistant,
    lang: string,
    context: { signal: AbortSignal }
  ): Promise<void> {
    try {
      if (!payload.content_attributes?.in_reply_to || !payload.content) {
        this.logger.warn('Reply message missing required attributes');
        const message = this.i18n.t('assistant.REPLY_ERROR', { lang });
        await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, message);
        return;
      }

      const replyToMessageId = payload.content_attributes.in_reply_to;
      const userMessage = payload.content.trim();

      this.logger.info(`Processing reply to message ${replyToMessageId} with content: "${userMessage}"`);

      // Try to find receipt by chatwoot message ID first
      let receipt = await this.businessEntityReceiptsService.findReceiptByChatwootMessageId(tenantId, replyToMessageId);

      if (!receipt) {
        // If not found by message ID, try to get the original message content and parse receipt ID
        const originalMessage = await this.chatwootMessageService.getOriginalMessage(
          chatwootInboxBridge,
          payload.conversation.id,
          replyToMessageId
        );

        if (originalMessage) {
          const receiptId = this.extractReceiptIdFromMessage(originalMessage);
          if (receiptId) {
            receipt = await this.businessEntityReceiptsService.getReceiptById(tenantId, receiptId);
          }
        }
      }

      if (!receipt) {
        this.logger.warn(`No receipt found for reply to message ${replyToMessageId}`);
        const message = this.i18n.t('assistant.RECEIPT_NOT_FOUND', { lang });
        await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, message);
        return;
      }

      // Get LLM config for AI processing
      const llmConfig = await this.llmService.resolve({
        processType: LLMProcessType.MANAGEMENT_AGENT,
        tenantId,
        agentId: LLMAgentId.MANAGEMENT_ASSISTANT_CHATBOT,
        context: {
          assistantId: assistant._id,
          businessEntityId: assistant.businessEntityId,
        },
      });

      // Process the modification request using AI
      const modificationRequest = await this.aiReceiptModificationAgentService.processModificationRequest(
        userMessage,
        receipt,
        llmConfig,
        context.signal
      );

      // Execute the modification
      await this.executeReceiptModification(tenantId, modificationRequest, chatwootInboxBridge, payload.conversation.id, lang);

    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error(`Failed to handle reply message: ${errMsg}`, stack);
      const msg = this.i18n.t('assistant.REPLY_PROCESSING_ERROR', { lang });
      await this.chatwootMessageService.sendMessage(chatwootInboxBridge, payload.conversation.id, msg);
    }
  }

  private extractReceiptIdFromMessage(message: any): ObjectId | null {
    // Look for receipt ID patterns in the message content
    const messageContent = message.content || '';
    const patterns = [
      /Receipt ID: ([a-f0-9]+)/i,
      /ID: ([a-f0-9]+)/i,
      /receipt[_-]id["\s:]+([a-f0-9]+)/i
    ];

    for (const pattern of patterns) {
      const match = messageContent.match(pattern);
      if (match && match[1]) {
        return new ObjectId(match[1]);
      }
    }

    return null;
  }

  private async executeReceiptModification(
    tenantId: ObjectId,
    modificationRequest: ReceiptModificationRequestDto,
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number,
    lang: string
  ): Promise<void> {
    try {
      if (modificationRequest.action === 'delete') {
        const deleted = await this.businessEntityReceiptsService.deleteOcrReceipt(tenantId, modificationRequest.receiptId);
        if (deleted) {
          const message = this.i18n.t('assistant.RECEIPT_DELETED', { lang });
          await this.chatwootMessageService.sendMessage(chatwootInboxBridge, conversationId, message);
        } else {
          const message = this.i18n.t('assistant.RECEIPT_DELETE_FAILED', { lang });
          await this.chatwootMessageService.sendMessage(chatwootInboxBridge, conversationId, message);
        }
      } else if (modificationRequest.action === 'update' && modificationRequest.updates) {
        // Spread the updates object
        const updates = { ...modificationRequest.updates };

        const updatedReceipt = await this.businessEntityReceiptsService.updateOcrReceipt(
          tenantId,
          modificationRequest.receiptId,
          updates
        );

        if (updatedReceipt) {
          const message = await this.formatReceiptMessage(updatedReceipt, lang, false);
          const summaryMessage = await this.generateSummaryMessage(tenantId, updatedReceipt.businessEntityId, lang);
          const fullMessage = this.i18n.t('assistant.RECEIPT_UPDATED', { lang }) + '\n' + message + summaryMessage;
          await this.chatwootMessageService.sendMessage(chatwootInboxBridge, conversationId, fullMessage);
        } else {
          const message = this.i18n.t('assistant.RECEIPT_UPDATE_FAILED', { lang });
          await this.chatwootMessageService.sendMessage(chatwootInboxBridge, conversationId, message);
        }
      }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error(`Failed to execute receipt modification: ${errMsg}`, stack);
      const msg = this.i18n.t('assistant.MODIFICATION_ERROR', { lang });
      await this.chatwootMessageService.sendMessage(chatwootInboxBridge, conversationId, msg);
    }
  }

  private async processReceiptsAndSendMessages(
    receipts: ReceiptDto[],
    assistant: ManagementBusinessAssistant,
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number,
    lang: string,
    inputCount: number,
    hasProcessingError: boolean = false
  ): Promise<void> {
    if (receipts.length > 0) {
      if (receipts.length === 1) {
        await this.sendSingleReceiptMessage(receipts[0], assistant, chatwootInboxBridge, conversationId, lang);
      } else {
        await this.sendMultipleReceiptMessages(receipts, assistant, chatwootInboxBridge, conversationId, lang);
      }
      this.logger.info(`Processed receipts and sent messages for ${receipts.length} receipts`);
    } else if (!hasProcessingError) {
      await this.sendNoReceiptsMessage(chatwootInboxBridge, conversationId, lang, inputCount);
    }
  }

  private async sendSingleReceiptMessage(
    receipt: ReceiptDto,
    assistant: ManagementBusinessAssistant,
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number,
    lang: string
  ): Promise<void> {
    const message = await this.formatReceiptMessage(receipt, lang, true);
    const summaryMessage = await this.generateSummaryMessage(assistant.tenantId!, receipt.businessEntityId, lang);
    const idMessage = this.i18n.t('assistant.RECEIPT_ID', { lang, args: { id: receipt._id } });
    const fullMessage = message + summaryMessage + '\n' + idMessage;

    await this.chatwootMessageService.sendMessage(chatwootInboxBridge, conversationId, fullMessage);
  }

  private async sendMultipleReceiptMessages(
    receipts: ReceiptDto[],
    assistant: ManagementBusinessAssistant,
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number,
    lang: string
  ): Promise<void> {
    for (const receipt of receipts) {
      const message = await this.formatReceiptMessage(receipt, lang, false);
      const idMessage = this.i18n.t('assistant.RECEIPT_ID', { lang, args: { id: receipt._id } });
      const fullMessage = message + '\n' + idMessage;
      await this.chatwootMessageService.sendMessage(chatwootInboxBridge, conversationId, fullMessage);
    }

    const summaryMessage = await this.generateSummaryMessage(assistant.tenantId!, receipts[0].businessEntityId, lang);
    await this.chatwootMessageService.sendMessage(chatwootInboxBridge, conversationId, summaryMessage);
  }

  private async formatReceiptMessage(receipt: ReceiptDto, lang: string, includeNewline: boolean): Promise<string> {
    const currency = receipt.totalAmount?.currency || 'USD';
    const amount = receipt.totalAmount?.amount || 0;
    const signedAmount = receipt.type === ReceiptType.INCOME ? `+${this.formatCurrency(amount, currency)}` : `-${this.formatCurrency(amount, currency)}`;
    let message = this.i18n.t('assistant.RECEIPT_AMOUNT_SIGNED', { lang, args: { amount: signedAmount } });

    if (receipt.items && receipt.items.length > 0) {
      message += this.i18n.t('assistant.RECEIPT_ITEMS_LIST', {
        lang,
        args: {
          items: receipt.items.map(item =>
            `${item.name}${item.categories && item.categories.length > 0 ? ` (${item.categories.join(', ')})` : ''} (${this.formatCurrency(item.price?.amount || 0, item.price?.currency)})`
          ).join(', ')
        }
      });
    }

    if (includeNewline) {
      message += '\n';
    }

    return message;
  }

  private async sendNoReceiptsMessage(
    chatwootInboxBridge: ExternalChatwootInboxBridge,
    conversationId: number | undefined,
    lang: string,
    inputCount: number
  ): Promise<void> {
    const message = this.i18n.t('assistant.NO_RECEIPTS_EXTRACTED', { lang, args: { count: inputCount } });
    this.logger.info(`No receipts extracted from input`);
    await this.chatwootMessageService.sendMessage(chatwootInboxBridge, conversationId, message);
  }

  private async generateSummaryMessage(tenantId: ObjectId, businessEntityId: ObjectId, lang: string): Promise<string> {
    const timezone = await this.getTimezoneForStore(businessEntityId, tenantId);

    const today = new Date();
    const todaySummary = await this.businessEntityReceiptsService.generateDailySummary(tenantId, today, timezone);
    const monthlySummary = await this.businessEntityReceiptsService.generateMonthlySummary(tenantId, today, timezone);

    let message = '';

    // Today's summary by currency
    if (todaySummary.currencies.length > 0) {
      message += '\n' + this.i18n.t('assistant.TODAY_SUMMARY', { lang }) + '\n';
      for (const currencyTotal of todaySummary.currencies) {
        message += this.i18n.t('assistant.CURRENCY_LINE', {
          lang,
          args: {
            currency: currencyTotal.currency,
            income: this.formatCurrency(currencyTotal.totalIncome, currencyTotal.currency),
            expenses: this.formatCurrency(currencyTotal.totalExpenses, currencyTotal.currency),
            net: this.formatCurrency(currencyTotal.totalIncome - currencyTotal.totalExpenses, currencyTotal.currency)
          }
        });
      }
    }

    // Monthly summary by currency
    if (monthlySummary.currencies.length > 0) {
      message += '\n' + this.i18n.t('assistant.MONTHLY_SUMMARY', { lang }) + '\n';
      for (const currencyTotal of monthlySummary.currencies) {
        message += this.i18n.t('assistant.CURRENCY_LINE', {
          lang,
          args: {
            currency: currencyTotal.currency,
            income: this.formatCurrency(currencyTotal.totalIncome, currencyTotal.currency),
            expenses: this.formatCurrency(currencyTotal.totalExpenses, currencyTotal.currency),
            net: this.formatCurrency(currencyTotal.totalIncome - currencyTotal.totalExpenses, currencyTotal.currency)
          }
        });
      }
    }

    return message;
  }

  async handleIncompleteReceiptReminders(): Promise<void> {
    
    // TODO EXTRACT IT INTO A JOB, AND RUN FOR ALL BUSINESSES

    // try {
    //   // Get all active accountant assistants
    //   const assistants = await this.managementBusinessAssistantService.findAllManagementBusinessAssistants();
    //   for (const assistant of assistants) {
    //     const tenantId = assistant.tenantId?.toString();
    //     if (!tenantId) continue;

    //     const lang = assistant.preferredLanguageCode || 'en';

    //     // Get incomplete receipts needing reminders using MongoDB filters
    //     const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    //     const receiptsNeedingReminders = await this.businessEntityReceiptsService.getIncompleteReceiptsNeedingReminders(
    //       tenantId,
    //       twoHoursAgo,
    //       2, // max 2 reminders
    //       twoHoursAgo // don't send more frequently than every 2 hours
    //     );

    //     if (receiptsNeedingReminders.length === 0) continue;

    //     // Group by conversationId
    //     const receiptsByConversation = new Map<number, ReceiptDto[]>();
    //     for (const receipt of receiptsNeedingReminders) {
    //       if (receipt.chatwootConversationId) {
    //         if (!receiptsByConversation.has(receipt.chatwootConversationId)) {
    //           receiptsByConversation.set(receipt.chatwootConversationId, []);
    //         }
    //         receiptsByConversation.get(receipt.chatwootConversationId)!.push(receipt);
    //       }
    //     }

    //     // Send reminders for each conversation
    //     for (const [conversationId, receipts] of receiptsByConversation) {
    //       try {
    //         // Get chatwoot bot for this assistant
    //         const chatwootInboxBridges = await this.chatwootInboxBridgeService.findChatwootInboxBridgesByAssistantId(assistant._id!.toString(), tenantId);
    //         if (chatwootInboxBridges.length === 0) continue;

    //         const chatwootInboxBridge = chatwootInboxBridges[0]; // Use the first one

    //         // Send individual reminder messages for each receipt
    //         const now = new Date();
    //         for (const receipt of receipts) {
    //           const issues: string[] = [];
    //           if (!receipt.totalAmount?.amount || receipt.totalAmount?.amount === 0) {
    //             issues.push(this.i18n.t('assistant.MISSING_TOTAL_AMOUNT', { lang }));
    //           }
    //           if (!receipt.type) {
    //             issues.push(this.i18n.t('assistant.MISSING_TYPE', { lang }));
    //           }
    //           if (!receipt.items || receipt.items.length === 0) {
    //             issues.push(this.i18n.t('assistant.MISSING_ITEMS', { lang }));
    //           }  // Generate a helpful description for the receipt
    //           const description = this.generateReceiptDescription(receipt);

    //           // Get timezone for formatting dates
    //           const timezone = await this.getTimezoneForStore(receipt.businessEntityId, tenantId);
    //           const formattedDate = formatDateInTimezone(receipt.createdAt, timezone, lang === 'vi' ? 'vi-VN' : 'en-US');

    //           const reminderMessage = this.i18n.t('assistant.REMINDER_RECEIPT_ITEM', {
    //             lang,
    //             args: {
    //               description: description,
    //               date: formattedDate,
    //               issues: issues.join(', ')
    //             }
    //           });

    //           // Add receipt ID to the end of the reminder
    //           const idMessage = this.i18n.t('assistant.RECEIPT_ID', { lang, args: { id: receipt._id } });
    //           const fullReminderMessage = reminderMessage + '\n' + idMessage;

    //           // Send reminder as reply to original message if we have the message ID
    //           if (receipt.chatwootMessageId) {
    //             await this.chatwootMessageService.sendReplyMessage(chatwootInboxBridge, conversationId, fullReminderMessage, receipt.chatwootMessageId);
    //           } else {
    //             await this.chatwootMessageService.sendMessage(chatwootInboxBridge, conversationId, fullReminderMessage);
    //           }

    //           // Update reminder counts and timestamps for this receipt
    //           const currentCount = receipt.incompleteRemindersCount || 0;
    //           this.logger.info(`Updating receipt ${receipt._id} reminder count to ${currentCount + 1}`);

    //           const updateResult = await this.businessesService.updateOcrReceipt(tenantId, receipt._id!, {
    //             incompleteRemindersCount: currentCount + 1,
    //             incompleteReminderSentAt: now
    //           });

    //           if (!updateResult) {
    //             this.logger.warn(`Failed to update receipt ${receipt._id} after sending reminder. TenantId: ${tenantId}`);
    //           }
    //         }

    //         this.logger.info(`Sent reminders for ${receipts.length} incomplete receipts in conversation ${conversationId}`);
    //       } catch (error) {
    //         this.logger.error(`Failed to send reminder for conversation ${conversationId}: ${error.message}`, error.stack);
    //       }
    //     }
    //   }
    // } catch (error) {
    //   this.logger.error(`Failed to handle incomplete receipt reminders: ${error.message}`, error.stack);
    // }
  }

  private generateReceiptDescription(receipt: ReceiptDto): string {
    // Generate a helpful description for the receipt based on available info
    const currency = receipt.totalAmount?.currency || 'USD';

    // If we have total amount, include it
    if (receipt.totalAmount?.amount && receipt.totalAmount.amount > 0) {
      const amount = this.formatCurrency(receipt.totalAmount.amount, currency);
      // If we have items, include first item name
      if (receipt.items && receipt.items.length > 0) {
        const firstItem = receipt.items[0].name;
        return `${amount} (${firstItem}${receipt.items.length > 1 ? ` + ${receipt.items.length - 1} more` : ''})`;
      }
      return `${amount} purchase`;
    }

    // If no amount but we have items, use first item
    if (receipt.items && receipt.items.length > 0) {
      const firstItem = receipt.items[0].name;
      return `${firstItem}${receipt.items.length > 1 ? ` + ${receipt.items.length - 1} more items` : ''}`;
    }

    // Fallback: just show the receipt ID or "Unknown purchase"
    return `Receipt ${receipt._id?.toString().slice(-6)}`;
  }

  async triggerTestNotification(tenantId: ObjectId, assistantId: string): Promise<void> {
    try {
      this.logger.info(`Triggering test notification for assistant ${assistantId}`);

      const message = 'TEST'; // TODO get from i18n file

      // Get the assistant configuration
      const assistantDoc = await this.managementAssistantStorage.findManagementAssistantById(new ObjectId(assistantId));
      if (assistantDoc && assistantDoc.tenantId.toString() !== tenantId.toString()) {
        throw new Error('Management business assistant not found');
      }
      const assistant = assistantDoc ? ManagementBusinessAssistantSchema.parse(assistantDoc) : null;
      if (!assistant) {
        throw new Error('Management business assistant not found');
      }

      // Get handover event receivers from management config
      const handoverEventReceivers = assistant.managementConfigSnapshot?.handoverEventReceivers;
      if (!handoverEventReceivers || handoverEventReceivers.length === 0) {
        this.logger.warn(`No handover event receivers configured for assistant ${assistantId}`);
        return;
      }

      // Send test notification to each receiver
      for (const receiver of handoverEventReceivers) {
        try {
          // Find the chatwoot inbox bridge
          const inboxBridge = await this.chatwootInboxBridgeService.findOneChatwootInboxBridge(receiver.inboxBridgeId, tenantId);
          if (!inboxBridge || !inboxBridge.isActive) {
            this.logger.warn(`Inbox bridge ${receiver.inboxBridgeId} not found or inactive for tenant ${tenantId}`);
            continue;
          }

          // Send test message to the conversation
          await this.chatwootMessageService.sendMessage(inboxBridge, receiver.chatwootConversationId, message);
          this.logger.info(`Sent test notification to conversation ${receiver.chatwootConversationId} via bridge ${receiver.inboxBridgeId}`);

        } catch (error) {
          const errMsg = error instanceof Error ? error.message : String(error);
          this.logger.error(`Failed to send test notification to receiver ${receiver.inboxBridgeId}:${receiver.chatwootConversationId}: ${errMsg}`);
          // Continue with other receivers
        }
      }

    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to trigger test notification for assistant ${assistantId}: ${errMsg}`);
      throw error;
    }
  }
}
