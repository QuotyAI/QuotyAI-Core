import { getLogger } from '@logtape/logtape';
import {
  listAllInboxes,
  listAllAccountAgentBots,
  createAnAccountAgentBot,
  updateAnAccountAgentBot,
  getDetailsOfASingleAccountAgentBot,
  getInboxAgentBot,
  updateAgentBot,
  getInbox,
  Inbox,
  AgentBot,
} from '../../../chatwoot/client/index.js';

export interface ChatwootConnectionConfig {
  baseUrl: string;
  apiToken: string;
  accountId: number;
}

export interface AgentBotCreateData {
  name: string;
  description?: string;
  outgoing_url: string;
  bot_type?: number;
}

export interface AgentBotUpdateData {
  name?: string;
  description?: string;
  outgoing_url?: string;
}

export interface ConnectionStatusResult {
  isConnected: boolean;
  agentBot?: AgentBot;
  inbox?: Inbox;
  error?: string;
}

export class ChatwootOperationsService {
  private readonly logger = getLogger(ChatwootOperationsService.name);

  constructor() {
    this.logger.info('ChatwootOperationsService initialized');
  }

  // Agent Bot Operations

  async getAgentBots(config: ChatwootConnectionConfig): Promise<AgentBot[]> {
    this.logger.info(`Getting agent bots for account: ${config.accountId}`);

    try {
      const response = await listAllAccountAgentBots({
        baseUrl: config.baseUrl,
        headers: {
          'api_access_token': config.apiToken,
          'Content-Type': 'application/json'
        },
        path: {
          account_id: config.accountId
        }
      });

      if (response.error) {
        throw new Error(`Failed to get agent bots: ${JSON.stringify(response.error)}`);
      }

      const agentBots = response.data || [];
      this.logger.info(`Retrieved ${agentBots.length} agent bots for account: ${config.accountId}`);
      return agentBots;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to get agent bots {*}', { error: message, stack });
      throw error;
    }
  }

  async createAgentBot(config: ChatwootConnectionConfig, botData: AgentBotCreateData): Promise<AgentBot> {
    this.logger.info(`Creating agent bot for account: ${config.accountId}`);

    try {
      const response = await createAnAccountAgentBot({
        baseUrl: config.baseUrl,
        headers: {
          'api_access_token': config.apiToken,
          'Content-Type': 'application/json'
        },
        body: {
          name: botData.name,
          description: botData.description || '',
          outgoing_url: botData.outgoing_url,
          bot_type: botData.bot_type || 0 // webhook bot
        },
        path: {
          account_id: config.accountId
        }
      });

      if (response.error) {
        throw new Error(`Failed to create agent bot: ${JSON.stringify(response.error)}`);
      }

      if (!response.data) {
        throw new Error('Agent bot creation response missing data');
      }

      this.logger.info(`Created agent bot: ${response.data.id} for account: ${config.accountId}`);
      return response.data;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to create agent bot {*}', { error: message, stack });
      throw error;
    }
  }

  async updateAgentBot(config: ChatwootConnectionConfig, agentBotId: number, updateData: AgentBotUpdateData): Promise<AgentBot> {
    this.logger.info(`Updating agent bot ${agentBotId} for account: ${config.accountId}`);

    try {
      const response = await updateAnAccountAgentBot({
        baseUrl: config.baseUrl,
        headers: {
          'api_access_token': config.apiToken,
          'Content-Type': 'application/json'
        },
        body: updateData,
        path: {
          account_id: config.accountId,
          id: agentBotId
        }
      });

      if (response.error) {
        throw new Error(`Failed to update agent bot: ${JSON.stringify(response.error)}`);
      }

      if (!response.data) {
        throw new Error('Agent bot update response missing data');
      }

      this.logger.info(`Updated agent bot: ${agentBotId} for account: ${config.accountId}`);
      return response.data;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to update agent bot {*}', { error: message, stack });
      throw error;
    }
  }

  async getAgentBotDetails(config: ChatwootConnectionConfig, agentBotId: number): Promise<AgentBot> {
    this.logger.info(`Getting agent bot details ${agentBotId} for account: ${config.accountId}`);

    try {
      const response = await getDetailsOfASingleAccountAgentBot({
        baseUrl: config.baseUrl,
        headers: {
          'api_access_token': config.apiToken,
          'Content-Type': 'application/json'
        },
        path: {
          account_id: config.accountId,
          id: agentBotId
        }
      });

      if (response.error) {
        throw new Error(`Failed to get agent bot details: ${JSON.stringify(response.error)}`);
      }

      if (!response.data) {
        throw new Error('Agent bot details response missing data');
      }

      this.logger.info(`Retrieved agent bot details: ${agentBotId} for account: ${config.accountId}`);
      return response.data;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to get agent bot details {*}', { error: message, stack });
      throw error;
    }
  }

  // Inbox Operations

  async getInboxes(config: ChatwootConnectionConfig): Promise<Inbox[]> {
    this.logger.info(`Getting inboxes for account: ${config.accountId}`);

    try {
      const response = await listAllInboxes({
        baseUrl: config.baseUrl,
        headers: {
          'api_access_token': config.apiToken,
          'Content-Type': 'application/json'
        },
        path: {
          account_id: config.accountId
        }
      });

      if (response.error) {
        throw new Error(`Failed to get inboxes: ${JSON.stringify(response.error)}`);
      }

      const inboxes = response.data?.payload || [];
      this.logger.info(`Retrieved ${inboxes.length} inboxes for account: ${config.accountId}`);
      return inboxes;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to get inboxes {*}', { error: message, stack });
      throw error;
    }
  }

  async getInboxDetails(config: ChatwootConnectionConfig, inboxId: number): Promise<Inbox> {
    this.logger.info(`Getting inbox details ${inboxId} for account: ${config.accountId}`);

    try {
      const response = await getInbox({
        baseUrl: config.baseUrl,
        headers: {
          'api_access_token': config.apiToken,
          'Content-Type': 'application/json'
        },
        path: {
          account_id: config.accountId,
          id: inboxId
        }
      });

      if (response.error) {
        throw new Error(`Failed to get inbox details: ${JSON.stringify(response.error)}`);
      }

      if (!response.data) {
        throw new Error('Inbox details response missing data');
      }

      this.logger.info(`Retrieved inbox details: ${inboxId} for account: ${config.accountId}`);
      return response.data;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to get inbox details {*}', { error: message, stack });
      throw error;
    }
  }

  async assignAgentBotToInbox(config: ChatwootConnectionConfig, inboxId: number, agentBotId: number): Promise<void> {
    this.logger.info(`Assigning agent bot ${agentBotId} to inbox ${inboxId} for account: ${config.accountId}`);

    try {
      const response = await updateAgentBot({
        baseUrl: config.baseUrl,
        headers: {
          'api_access_token': config.apiToken,
          'Content-Type': 'application/json'
        },
        body: {
          agent_bot: agentBotId,
        },
        path: {
          account_id: config.accountId,
          id: inboxId,
        },
      });

      if (response.error) {
        throw new Error(`Failed to assign agent bot to inbox: ${JSON.stringify(response.error)}`);
      }

      this.logger.info(`Successfully assigned agent bot ${agentBotId} to inbox ${inboxId}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to assign agent bot to inbox {*}', { error: message, stack });
      throw error;
    }
  }

  async getInboxAgentBot(config: ChatwootConnectionConfig, inboxId: number): Promise<AgentBot | null> {
    this.logger.info(`Getting agent bot for inbox ${inboxId} in account: ${config.accountId}`);

    try {
      const response = await getInboxAgentBot({
        baseUrl: config.baseUrl,
        headers: {
          'api_access_token': config.apiToken,
          'Content-Type': 'application/json'
        },
        path: {
          account_id: config.accountId,
          id: inboxId
        }
      });

      if (response.error) {
        this.logger.debug(`No agent bot found for inbox ${inboxId}: ${JSON.stringify(response.error)}`);
        return null;
      }

      // The API returns 204 with AgentBot data if a bot is assigned, otherwise it might return an error or null
      let agentBot = (response.data as any)?.['agent_bot'] as AgentBot;
      if (!agentBot) {
        agentBot = response.data as AgentBot;
      }

      return agentBot || null;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.debug(`No agent bot found for inbox ${inboxId}: ${message}`);
      return null;
    }
  }

  // Connection Status Operations

  async checkAgentBotConnection(
    config: ChatwootConnectionConfig,
    inboxId: number,
    expectedAgentBotId?: number,
    expectedWebhookBase?: string
  ): Promise<ConnectionStatusResult> {
    this.logger.info(`Checking agent bot connection for inbox ${inboxId} in account: ${config.accountId}`);

    try {
      // Check if inbox exists
      const inbox = await this.getInboxDetails(config, inboxId);

      // Check agent bot assignment
      const agentBot = await this.getInboxAgentBot(config, inboxId);

      if (!agentBot) {
        return {
          isConnected: false,
          inbox,
          error: 'No agent bot assigned to inbox'
        };
      }

      // Verify agent bot ID matches if expected
      if (expectedAgentBotId && agentBot.id !== expectedAgentBotId) {
        return {
          isConnected: false,
          agentBot,
          inbox,
          error: `Agent bot ID mismatch. Expected: ${expectedAgentBotId}, Got: ${agentBot.id}`
        };
      }

      // Check agent bot configuration if webhook base is provided
      if (expectedWebhookBase && agentBot.id) {
        const botDetails = await this.getAgentBotDetails(config, agentBot.id);

        if (!botDetails.outgoing_url) {
          return {
            isConnected: false,
            agentBot,
            inbox,
            error: 'Agent bot missing outgoing URL'
          };
        }
      }

      return {
        isConnected: true,
        agentBot,
        inbox
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Error checking agent bot connection for inbox {*}', { inboxId, error: message, stack });
      return {
        isConnected: false,
        error: message
      };
    }
  }
}
