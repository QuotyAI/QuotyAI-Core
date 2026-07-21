import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { ExternalChatwootAccountDoc } from '../../../collections/omnichannel.collections.js';
import { ChatwootInboxBridgeDoc } from '../../../collections/omnichannel.collections.js';
import { AssistantRole as AssistantRoleEnum } from '../../../schemas/enums.schema.js';
import {
  ConnectExternalChatwootInboxBridge,
  CreateExternalChatwootAccount,
  CreateExternalChatwootInboxBridge,
  ExternalChatwootAccount as ExternalChatwootAccountDto,
  ExternalChatwootAccountSchema,
  ExternalChatwootInboxBridge,
  ExternalChatwootInboxBridgeSchema,
  InboxAgentBotInfo,
  UpdateExternalChatwootAccount,
} from '../../../schemas/omnichannel/chatwoot.schema.js';
import { Inbox, AgentBot } from '../../../chatwoot/client/index.js';
import { ApiKeyService } from '../../api-key.service.js';
import { ChatwootOperationsService } from './chatwoot-operations.service.js';
import { ChatwootStorage } from '../../../storage/omnichannel/chatwoot-storage.js';
import { env } from '../../../config/env.config.js';

// Use enum for comparisons
const AssistantRole = AssistantRoleEnum;

@injectable()
export class ExternalChatwootService {
  private readonly logger = getLogger(ExternalChatwootService.name);

  constructor(
    private readonly chatwootStorage: ChatwootStorage,
    private apiKeyService: ApiKeyService,
    private chatwootOperationsService: ChatwootOperationsService,
  ) {
    this.logger.info('ExternalChatwootService initialized');
  }

  async createExternalChatwootAccount(
    tenantId: ObjectId,
    createDto: CreateExternalChatwootAccount
  ): Promise<ExternalChatwootAccountDto> {
    this.logger.info(`Creating external Chatwoot account for tenant: ${tenantId}`);

    try {
      const created = await this.chatwootStorage.createExternalAccount({
        tenantId,
        name: createDto.name,
        host: createDto.host,
        accountId: createDto.accountId,
        userAdminAccessToken: createDto.userAdminAccessToken,
      });

      this.logger.info(`Created external Chatwoot account: ${created._id} for tenant: ${tenantId}`);
      return ExternalChatwootAccountSchema.parse(created);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to create external Chatwoot account {*}', { error: message, stack });
      throw error;
    }
  }

  async getExternalChatwootAccounts(tenantId: ObjectId): Promise<ExternalChatwootAccountDto[]> {
    this.logger.info(`Retrieving external Chatwoot accounts for tenant: ${tenantId}`);

    try {
      const accounts = await this.chatwootStorage.findAllExternalAccountsByTenant(tenantId);

      this.logger.info(`Retrieved ${accounts.length} external Chatwoot accounts for tenant: ${tenantId}`);
      return accounts.map(account => ExternalChatwootAccountSchema.parse(account));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to retrieve external Chatwoot accounts {*}', { error: message, stack });
      throw error;
    }
  }

  async getExternalChatwootAccountById(
    accountId: string,
    tenantId: ObjectId
  ): Promise<ExternalChatwootAccountDto | null> {
    this.logger.info(`Retrieving external Chatwoot account: ${accountId} for tenant: ${tenantId}`);

    try {
      const account = await this.chatwootStorage.findExternalAccountById(new ObjectId(accountId));
      if (!account || account.tenantId.toString() !== tenantId.toString()) {
        this.logger.warn(`External Chatwoot account not found: ${accountId} for tenant: ${tenantId}`);
        return null;
      }

      this.logger.info(`Retrieved external Chatwoot account: ${accountId}`);
      return ExternalChatwootAccountSchema.parse(account);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to retrieve external Chatwoot account {*}', { error: message, stack });
      throw error;
    }
  }

  /**
   * Get full external Chatwoot account data including sensitive information (for internal service use only)
   */
  async getFullExternalChatwootAccountById(
    accountId: string,
    tenantId: ObjectId
  ): Promise<ExternalChatwootAccountDoc | null> {
    this.logger.info(`Retrieving full external Chatwoot account: ${accountId} for tenant: ${tenantId}`);

    try {
      const account = await this.chatwootStorage.findExternalAccountById(new ObjectId(accountId));
      if (!account || account.tenantId.toString() !== tenantId.toString()) {
        this.logger.warn(`Full external Chatwoot account not found: ${accountId} for tenant: ${tenantId}`);
        return null;
      }

      this.logger.info(`Retrieved full external Chatwoot account: ${accountId}`);
      return account;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to retrieve full external Chatwoot account {*}', { error: message, stack });
      throw error;
    }
  }

  async updateExternalChatwootAccount(
    accountId: string,
    tenantId: ObjectId,
    updateDto: UpdateExternalChatwootAccount
  ): Promise<ExternalChatwootAccountDto | null> {
    this.logger.info(`Updating external Chatwoot account: ${accountId} for tenant: ${tenantId}`);

    try {
      const updateData: Partial<ExternalChatwootAccountDoc> = {};
      if (updateDto.name !== undefined) updateData.name = updateDto.name;
      if (updateDto.host !== undefined) updateData.host = updateDto.host;
      if (updateDto.accountId !== undefined) updateData.accountId = updateDto.accountId;
      if (updateDto.userAdminAccessToken !== undefined) updateData.userAdminAccessToken = updateDto.userAdminAccessToken;

      const result = await this.chatwootStorage.updateExternalAccount(new ObjectId(accountId), updateData);

      if (!result) {
        this.logger.warn(`External Chatwoot account not found for update: ${accountId}`);
        return null;
      }

      this.logger.info(`Updated external Chatwoot account: ${accountId}`);
      return ExternalChatwootAccountSchema.parse(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to update external Chatwoot account {*}', { error: message, stack });
      throw error;
    }
  }

  async deleteExternalChatwootAccount(accountId: string, tenantId: ObjectId): Promise<boolean> {
    this.logger.info(`Deleting external Chatwoot account: ${accountId} for tenant: ${tenantId}`);

    try {
      const result = await this.chatwootStorage.updateExternalAccount(new ObjectId(accountId), { deletedAt: new Date() } as Partial<ExternalChatwootAccountDoc>);
      const success = !!result;
      if (success) {
        this.logger.info(`Deleted external Chatwoot account: ${accountId}`);
      } else {
        this.logger.warn(`External Chatwoot account not found for deletion: ${accountId}`);
      }
      return success;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to delete external Chatwoot account {*}', { error: message, stack });
      throw error;
    }
  }

  // Inbox management methods

  async getInboxes(accountId: string, tenantId: ObjectId): Promise<Inbox[]> {
    this.logger.info(`Getting inboxes for external account: ${accountId}`);

    try {
      const fullAccount = await this.chatwootStorage.findExternalAccountById(new ObjectId(accountId));
      if (!fullAccount || fullAccount.tenantId.toString() !== tenantId.toString()) {
        throw new Error('External Chatwoot account not found');
      }

      const config = {
        baseUrl: fullAccount.host,
        apiToken: fullAccount.userAdminAccessToken,
        accountId: fullAccount.accountId
      };

      return await this.chatwootOperationsService.getInboxes(config);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to get inboxes {*}', { error: message, stack });
      throw error;
    }
  }

  async getAgentBotForInboxes(accountId: string, tenantId: ObjectId): Promise<InboxAgentBotInfo[]> {
    this.logger.info(`Getting agent bots for all inboxes in external account: ${accountId}`);

    try {
      const fullAccount = await this.chatwootStorage.findExternalAccountById(new ObjectId(accountId));
      if (!fullAccount || fullAccount.tenantId.toString() !== tenantId.toString()) {
        throw new Error('External Chatwoot account not found');
      }

      // Get all inboxes for the account
      const inboxes = await this.getInboxes(accountId, tenantId);
      this.logger.info(`Retrieved ${inboxes.length} inboxes, now checking agent bots for each`);

      const config = {
        baseUrl: fullAccount.host,
        apiToken: fullAccount.userAdminAccessToken,
        accountId: fullAccount.accountId
      };

      // For each inbox, get the associated agent bot and link to our bot
      const inboxAgentBots: InboxAgentBotInfo[] = [];

      for (const inbox of inboxes) {
        try {
          const agentBot = await this.chatwootOperationsService.getInboxAgentBot(config, inbox.id!);

          // Try to find our corresponding bot document
          let inboxBridge: ChatwootInboxBridgeDoc | null = null;
          if (agentBot?.id) {
            const bridges = await this.chatwootStorage.findInboxBridgesByTenant(tenantId);
            inboxBridge = bridges.find(b =>
              b.parentExternalAccountId?.toString() === new ObjectId(accountId).toString() &&
              b.chatwootAgentBotId === agentBot.id
            ) || null;
          }

          // Transform inboxBridge to DTO (convert ObjectId to string)
          const transformedInboxBridge = inboxBridge ? ExternalChatwootInboxBridgeSchema.parse(inboxBridge) : null;

          inboxAgentBots.push({ inbox, agentBot: (agentBot ?? undefined), inboxBridge: (transformedInboxBridge ?? undefined) });
        } catch (error) {
          // If there's an error getting the agent bot for this inbox (e.g., no bot assigned), log it and continue
          const message = error instanceof Error ? error.message : String(error);
          this.logger.debug(`No agent bot found for inbox ${inbox.id}: ${message}`);
          inboxAgentBots.push({ inbox, agentBot: undefined, inboxBridge: undefined });
        }
      }

      this.logger.info(`Retrieved agent bot information for ${inboxAgentBots.length} inboxes`);
      return inboxAgentBots;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to get agent bots for inboxes {*}', { error: message, stack });
      throw error;
    }
  }

  // Agent Bot management methods

  async getAgentBots(accountId: string, tenantId: ObjectId): Promise<AgentBot[]> {
    this.logger.info(`Getting agent bots for external account: ${accountId}`);

    try {
      const fullAccount = await this.chatwootStorage.findExternalAccountById(new ObjectId(accountId));
      if (!fullAccount || fullAccount.tenantId.toString() !== tenantId.toString()) {
        throw new Error('External Chatwoot account not found');
      }

      const config = {
        baseUrl: fullAccount.host,
        apiToken: fullAccount.userAdminAccessToken,
        accountId: fullAccount.accountId
      };

      return await this.chatwootOperationsService.getAgentBots(config);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to get agent bots {*}', { error: message, stack });
      throw error;
    }
  }

  async createAgentBot(
    accountId: string,
    tenantId: ObjectId,
    botData: { name: string; description?: string; outgoing_url: string; bot_type?: number }
  ): Promise<AgentBot> {
    this.logger.info(`Creating agent bot for external account: ${accountId}`);

    try {
      const fullAccount = await this.chatwootStorage.findExternalAccountById(new ObjectId(accountId));
      if (!fullAccount || fullAccount.tenantId.toString() !== tenantId.toString()) {
        throw new Error('External Chatwoot account not found');
      }

      const config = {
        baseUrl: fullAccount.host,
        apiToken: fullAccount.userAdminAccessToken,
        accountId: fullAccount.accountId
      };

      const agentBotData = {
        name: botData.name,
        description: botData.description,
        outgoing_url: botData.outgoing_url,
        bot_type: botData.bot_type
      };

      return await this.chatwootOperationsService.createAgentBot(config, agentBotData);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to create agent bot {*}', { error: message, stack });
      throw error;
    }
  }

  async updateAgentBot(
    accountId: string,
    tenantId: ObjectId,
    agentBotId: number,
    updateData: { name?: string; description?: string; outgoing_url?: string }
  ): Promise<AgentBot> {
    this.logger.info(`Updating agent bot ${agentBotId} for external account: ${accountId}`);

    try {
      const fullAccount = await this.chatwootStorage.findExternalAccountById(new ObjectId(accountId));
      if (!fullAccount || fullAccount.tenantId.toString() !== tenantId.toString()) {
        throw new Error('External Chatwoot account not found');
      }

      const config = {
        baseUrl: fullAccount.host,
        apiToken: fullAccount.userAdminAccessToken,
        accountId: fullAccount.accountId
      };

      return await this.chatwootOperationsService.updateAgentBot(config, agentBotId, updateData);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to update agent bot {*}', { error: message, stack });
      throw error;
    }
  }

  async getAgentBotDetails(accountId: string, tenantId: ObjectId, agentBotId: number): Promise<AgentBot> {
    this.logger.info(`Getting agent bot details ${agentBotId} for external account: ${accountId}`);

    try {
      const fullAccount = await this.chatwootStorage.findExternalAccountById(new ObjectId(accountId));
      if (!fullAccount || fullAccount.tenantId.toString() !== tenantId.toString()) {
        throw new Error('External Chatwoot account not found');
      }

      const config = {
        baseUrl: fullAccount.host,
        apiToken: fullAccount.userAdminAccessToken,
        accountId: fullAccount.accountId
      };

      return await this.chatwootOperationsService.getAgentBotDetails(config, agentBotId);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to get agent bot details {*}', { error: message, stack });
      throw error;
    }
  }

  async createExternalChatwootInboxBridge(tenantId: ObjectId, createDto: CreateExternalChatwootInboxBridge): Promise<ExternalChatwootInboxBridge> {
    this.logger.info(`Creating external Chatwoot inbox for tenant: ${tenantId}`);

    try {
      // Get the external Chatwoot account
      const account = await this.getExternalChatwootAccountById(createDto.parentExternalAccountId, tenantId);
      if (!account) {
        throw new Error('External Chatwoot account not found');
      }

      // Get the full account data for API calls
      const fullAccount = await this.chatwootStorage.findExternalAccountById(new ObjectId(createDto.parentExternalAccountId));
      if (!fullAccount || fullAccount.tenantId.toString() !== tenantId.toString()) {
        throw new Error('External Chatwoot account not found');
      }

      // Generate a unique bot name
      const botName = `QuotyAI Bot - ${new ObjectId().toString().slice(-8)}`;

      // Create MongoDB bot document first to get the _id for webhook URL
      const bot = await this.createExternalChatwootInboxBridgeDocument(tenantId, {
        name: botName,
        parentExternalAccountId: createDto.parentExternalAccountId,
        chatwootHost: fullAccount.host,
        userAdminToken: fullAccount.userAdminAccessToken,
        chatwootAccountId: fullAccount.accountId,
        apiKeyId: createDto.apiKeyId,
        isActive: true,
        assistantRole: createDto.assistantRole,
        businessEntityId: createDto.businessEntityId || undefined,
        environmentName: createDto.environmentName || undefined,
      });

      // Get API key for webhook URL construction
      const apiKey = await this.apiKeyService.findOneApiKey(createDto.apiKeyId, tenantId);
      if (!apiKey) {
        throw new Error('API key not found');
      }

      // Construct webhook callback URL
      if (!bot._id) {
        throw new Error('Bot creation failed - missing _id');
      }
      const baseUrl = env('QUOTYAI_CALLBACK_URL') || 'http://localhost:3000/callback';
      const webhookUrl = `${baseUrl}/chatwoot/${bot._id.toString()}?apiKey=${apiKey.key}`;

      // Create agent bot in external Chatwoot instance
      const agentBot = await this.createAgentBot(
        createDto.parentExternalAccountId,
        tenantId,
        {
          name: botName,
          description: `QuotyAI bot for tenant ${tenantId}`,
          outgoing_url: webhookUrl,
          bot_type: 0 // webhook bot
        }
      );

      // Update MongoDB bot document with access token
      const updatedBot = await this.saveAccessTokenForExternalChatwootInboxBridge(
        bot._id.toString(),
        tenantId,
        {
          chatwootAgentBotAccessToken: agentBot.access_token!,
          chatwootAgentBotId: agentBot.id!
        }
      );

      if (!updatedBot) {
        throw new Error('Failed to update bot with access token');
      }

      if (createDto.chatwootInboxId) {
        // Assign the agent bot to the inbox
        const config = {
          baseUrl: fullAccount.host,
          apiToken: fullAccount.userAdminAccessToken,
          accountId: fullAccount.accountId
        };

        await this.chatwootOperationsService.assignAgentBotToInbox(config, createDto.chatwootInboxId, agentBot.id!);
      }

      this.logger.info(`Created external Chatwoot inbox with ID: ${updatedBot._id}`);
      return updatedBot;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to create external Chatwoot inbox {*}', { error: message, stack });
      throw error;
    }
  }

  async connectExternalChatwootInboxBridge(tenantId: ObjectId, connectDto: ConnectExternalChatwootInboxBridge): Promise<ExternalChatwootInboxBridge> {
    this.logger.info(`Connecting external Chatwoot inbox for tenant: ${tenantId}`);

    try {
      // Get the external Chatwoot account
      const account = await this.getExternalChatwootAccountById(connectDto.parentExternalAccountId, tenantId);
      if (!account) {
        throw new Error('External Chatwoot account not found');
      }

      // Get the full account data for API calls
      const fullAccount = await this.chatwootStorage.findExternalAccountById(new ObjectId(connectDto.parentExternalAccountId));
      if (!fullAccount || fullAccount.tenantId.toString() !== tenantId.toString()) {
        throw new Error('External Chatwoot account not found');
      }

      // Get API key for validation
      const apiKey = await this.apiKeyService.findOneApiKey(connectDto.apiKeyId, tenantId);
      if (!apiKey) {
        throw new Error('API key not found');
      }

      // Generate a bot name based on the connected bot
      const botName = `Connected Inbox - ${new ObjectId().toString().slice(-8)}`;

      // Create MongoDB bot document for the connected bot
      const botDocument: ChatwootInboxBridgeDoc = {
        _id: new ObjectId(),
        tenantId: new ObjectId(tenantId),
        name: botName,
        isActive: true,
        parentExternalAccountId: new ObjectId(connectDto.parentExternalAccountId),
        chatwootHost: fullAccount.host,
        chatwootUserAdminToken: fullAccount.userAdminAccessToken,
        chatwootAgentBotAccessToken: connectDto.botAccessToken,
        chatwootAccountId: fullAccount.accountId,
        apiKeyId: new ObjectId(connectDto.apiKeyId),
        createdAt: new Date(),
      };

      // Add optional fields if provided
      if (connectDto.businessEntityId) {
        botDocument.businessEntityId = new ObjectId(connectDto.businessEntityId);
      }

      if (connectDto.environmentName) {
        botDocument.environmentName = connectDto.environmentName;
      }

      if (connectDto.assistantRole) {
        botDocument.assistantRole = connectDto.assistantRole as unknown as typeof botDocument.assistantRole;
      }

      const created = await this.chatwootStorage.createInboxBridge({
        tenantId: new ObjectId(tenantId),
        name: botName,
        isActive: true,
        parentExternalAccountId: new ObjectId(connectDto.parentExternalAccountId),
        chatwootHost: fullAccount.host,
        chatwootUserAdminToken: fullAccount.userAdminAccessToken,
        chatwootAccountId: fullAccount.accountId,
        chatwootAgentBotAccessToken: connectDto.botAccessToken,
        apiKeyId: new ObjectId(connectDto.apiKeyId),
        assistantRole: connectDto.assistantRole as AssistantRoleEnum | undefined,
        businessEntityId: connectDto.businessEntityId ? new ObjectId(connectDto.businessEntityId) : undefined,
        environmentName: connectDto.environmentName,
      });

      this.logger.info(`Connected external Chatwoot inbox with ID: ${created._id}`);
      return created as unknown as ExternalChatwootInboxBridge;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to connect external Chatwoot inbox {*}', { error: message, stack });
      throw error;
    }
  }

  private async createExternalChatwootInboxBridgeDocument(
    tenantId: ObjectId,
    botData: {
      name: string;
      parentExternalAccountId: string;
      chatwootHost: string;
      userAdminToken: string;
      chatwootAccountId: number;
      apiKeyId: string;
      isActive: boolean;
      businessEntityId?: string;
      environmentName?: string;
      assistantRole?: AssistantRoleEnum;
    }
  ): Promise<ExternalChatwootInboxBridge> {
    this.logger.info(`Creating external Chatwoot inbox document for tenant: ${tenantId}`);

    try {
      const created = await this.chatwootStorage.createInboxBridge({
        tenantId: new ObjectId(tenantId),
        name: botData.name,
        isActive: botData.isActive,
        parentExternalAccountId: new ObjectId(botData.parentExternalAccountId),
        chatwootHost: botData.chatwootHost,
        chatwootUserAdminToken: botData.userAdminToken,
        chatwootAgentBotAccessToken: '', // Will be updated after agent bot creation
        chatwootAccountId: botData.chatwootAccountId,
        apiKeyId: new ObjectId(botData.apiKeyId),
        ...(botData.businessEntityId ? { businessEntityId: new ObjectId(botData.businessEntityId) } : {}),
        ...(botData.environmentName ? { environmentName: botData.environmentName } : {}),
        ...(botData.assistantRole ? { assistantRole: botData.assistantRole } : {}),
      });

      this.logger.info(`Created external Chatwoot inbox document with ID: ${created._id}`);
      return created as unknown as ExternalChatwootInboxBridge;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to create external Chatwoot inbox document {*}', { error: message, stack });
      throw error;
    }
  }

  private async saveAccessTokenForExternalChatwootInboxBridge(
    inboxBridgeId: string,
    tenantId: ObjectId,
    updateData: { chatwootAgentBotAccessToken: string; chatwootAgentBotId: number }
  ): Promise<ExternalChatwootInboxBridge | null> {
    this.logger.info(`Updating access token for external Chatwoot inbox: ${inboxBridgeId}`);

    try {
      const result = await this.chatwootStorage.updateInboxBridge(new ObjectId(inboxBridgeId), {
        chatwootAgentBotAccessToken: updateData.chatwootAgentBotAccessToken,
        chatwootAgentBotId: updateData.chatwootAgentBotId,
      } as Partial<ChatwootInboxBridgeDoc>);

      if (!result) {
        this.logger.error(`Failed to update access token for external Chatwoot inbox: ${inboxBridgeId}`);
        return null;
      }

      // Ensure chatwootAgentBotId is always saved
      if (!result.chatwootAgentBotId) {
        this.logger.error(`Critical error: chatwootAgentBotId was not saved for external Chatwoot inbox: ${inboxBridgeId}`);
        throw new Error('Failed to save chatwootAgentBotId for external Chatwoot inbox');
      }

      this.logger.info(`Successfully updated access token for external Chatwoot inbox: ${inboxBridgeId}, bot ID: ${result.chatwootAgentBotId}`);
      return result as unknown as ExternalChatwootInboxBridge;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to update access token for external Chatwoot inbox {*}', { error: message, stack });
      throw error;
    }
  }

  async reconnectInboxToAgentBot(accountId: string, tenantId: ObjectId, inboxId: number): Promise<ExternalChatwootInboxBridge> {
    this.logger.info(`Reconnecting inbox ${inboxId} to agent bot for external account: ${accountId}, tenant: ${tenantId}`);

    try {
      // Get the external Chatwoot account
      const account = await this.getFullExternalChatwootAccountById(accountId, tenantId);
      if (!account) {
        throw new Error('External Chatwoot account not found');
      }

      // Find an existing inbox bridge for this account and tenant
      const bridges = await this.chatwootStorage.findInboxBridgesByTenant(tenantId);
      const inboxBridge = bridges.find(b =>
        b.parentExternalAccountId?.toString() === new ObjectId(accountId).toString()
      );

      if (!inboxBridge) {
        throw new Error(`No inbox bridge found for external account: ${accountId}`);
      }

      if (!inboxBridge.chatwootAgentBotId) {
        throw new Error('Inbox bridge missing agent bot ID');
      }

      // Reconnect the agent bot to the specified inbox
      const config = {
        baseUrl: account.host,
        apiToken: account.userAdminAccessToken,
        accountId: account.accountId
      };

      await this.chatwootOperationsService.assignAgentBotToInbox(config, inboxId, inboxBridge.chatwootAgentBotId);

      // Update the document with reconnection timestamp and latest connected inbox ID
      await this.chatwootStorage.updateInboxBridge(inboxBridge._id, {
        latestConnectedChatwootInboxId: inboxId,
      } as Partial<ChatwootInboxBridgeDoc>);

      // Return the updated inbox bridge
      const updatedBridge = await this.chatwootStorage.findInboxBridgeById(inboxBridge._id);
      if (!updatedBridge) {
        throw new Error('Failed to retrieve updated inbox bridge after reconnection');
      }

      this.logger.info(`Successfully reconnected agent bot ${inboxBridge.chatwootAgentBotId} to inbox ${inboxId}`);
      return updatedBridge as unknown as ExternalChatwootInboxBridge;

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to reconnect inbox to agent bot {*}', { error: message, stack });
      throw error;
    }
  }
}
