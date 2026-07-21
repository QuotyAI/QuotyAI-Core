import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { ChatwootInboxBridgeDoc } from '../../../collections/omnichannel.collections.js';
import { AssistantRole } from '../../../schemas/enums.schema.js';
import { ExternalChatwootInboxBridge, ExternalChatwootInboxBridgeSchema, UpdateExternalChatwootInboxBridge } from '../../../schemas/omnichannel/chatwoot.schema.js';
import { ChatwootStorage } from '../../../storage/omnichannel/chatwoot-storage.js';

@injectable()
export class ChatwootInboxBridgeService {
  private readonly logger = getLogger(ChatwootInboxBridgeService.name);

  constructor(
    private readonly chatwootStorage: ChatwootStorage
  ) {
    this.logger.info('ChatwootInboxBridgeService initialized');
  }

  async findAllChatwootInboxBridges(tenantId: ObjectId): Promise<ExternalChatwootInboxBridge[]> {
    this.logger.info(`Finding all Chatwoot inboxes for tenant: ${tenantId}`);

    try {
      const inboxBridges = await this.chatwootStorage.findInboxBridgesByTenant(tenantId);

      this.logger.info(`Successfully retrieved ${inboxBridges.length} Chatwoot inboxes for tenant: ${tenantId}`);
      return inboxBridges.map(inboxBridge => ExternalChatwootInboxBridgeSchema.parse(inboxBridge));
    } catch (error) {
      this.logger.error('Failed to find all Chatwoot inboxes {*}', { error });
      throw error;
    }
  }

  async findOneChatwootInboxBridge(inboxBridgeId: string, tenantId: ObjectId): Promise<ExternalChatwootInboxBridge | null> {
    this.logger.debug(`Finding Chatwoot inbox: ${inboxBridgeId} for tenant: ${tenantId}`);

    try {
      const inboxBridge = await this.chatwootStorage.findInboxBridgeById(new ObjectId(inboxBridgeId));

      if (inboxBridge) {
        if (inboxBridge.tenantId.toString() !== tenantId.toString()) {
          this.logger.warn(`Chatwoot inbox not found: ${inboxBridgeId} for tenant: ${tenantId}`);
          return null;
        }
        this.logger.debug(`Successfully found Chatwoot inbox: ${inboxBridge.name} (${inboxBridgeId})`);
      } else {
        this.logger.warn(`Chatwoot inbox not found: ${inboxBridgeId} for tenant: ${tenantId}`);
      }

      return inboxBridge ? ExternalChatwootInboxBridgeSchema.parse(inboxBridge) : null;
    } catch (error) {
      this.logger.error('Failed to find Chatwoot inbox {*}', { inboxBridgeId, error });
      throw error;
    }
  }

  async deleteChatwootInboxBridge(inboxBridgeId: string, tenantId: ObjectId): Promise<boolean> {
    try {
      const result = await this.chatwootStorage.updateInboxBridge(new ObjectId(inboxBridgeId), { deletedAt: new Date() } as Partial<ChatwootInboxBridgeDoc>);
      const deleted = !!result;

      if (deleted) {
        this.logger.debug(`Successfully soft deleted Chatwoot inbox: ${inboxBridgeId}`);
      } else {
        this.logger.warn(`Chatwoot inbox not found for deletion: ${inboxBridgeId} for tenant: ${tenantId}`);
      }

      return deleted;
    } catch (error) {
      this.logger.error('Failed to soft delete Chatwoot inbox {*}', { inboxBridgeId, error });
      throw error;
    }
  }

  async reassignBot(inboxBridgeId: string, tenantId: ObjectId, assistantRole: AssistantRole, businessEntityId: string, environmentName: string): Promise<ExternalChatwootInboxBridge | null> {
    this.logger.debug(`Reassigning Chatwoot inbox: ${inboxBridgeId} to assistant role: ${assistantRole}, businessEntity: ${businessEntityId}, env: ${environmentName}`);

    try {
      await this.chatwootStorage.updateInboxBridge(new ObjectId(inboxBridgeId), {
        assistantRole: assistantRole,
        businessEntityId: new ObjectId(businessEntityId),
        environmentName: environmentName,
      } as Partial<ChatwootInboxBridgeDoc>);

      return this.findOneChatwootInboxBridge(inboxBridgeId, tenantId);
    } catch (error) {
      this.logger.error('Failed to reassign bot {*}', { inboxBridgeId, error });
      throw error;
    }
  }

  async updateChatwootInboxBridge(inboxBridgeId: string, tenantId: ObjectId, updateData: UpdateExternalChatwootInboxBridge): Promise<ExternalChatwootInboxBridge | null> {
    this.logger.info(`Updating Chatwoot inbox: ${inboxBridgeId} for tenant: ${tenantId}`);

    try {
      const updateObj: Partial<ChatwootInboxBridgeDoc> = {};

      // Map the update data to the correct field names with proper type conversion
      if (updateData.name !== undefined) updateObj.name = updateData.name;
      if (updateData.isActive !== undefined) updateObj.isActive = updateData.isActive;
      if (updateData.chatwootInboxId !== undefined) updateObj.createdChatwootInboxId = updateData.chatwootInboxId;
      if (updateData.chatwootHost !== undefined) updateObj.chatwootHost = updateData.chatwootHost;
      if (updateData.userAdminToken !== undefined) updateObj.chatwootUserAdminToken = updateData.userAdminToken;
      if (updateData.botAccessToken !== undefined) updateObj.chatwootAgentBotAccessToken = updateData.botAccessToken;
      if (updateData.chatwootAccountId !== undefined) updateObj.chatwootAccountId = updateData.chatwootAccountId;
      if (updateData.apiKeyId !== undefined) updateObj.apiKeyId = new ObjectId(updateData.apiKeyId);
      if (updateData.assistantRole !== undefined) updateObj.assistantRole = updateData.assistantRole;
      if (updateData.businessEntityId !== undefined) updateObj.businessEntityId = updateData.businessEntityId ? new ObjectId(updateData.businessEntityId) : undefined;
      if (updateData.environmentName !== undefined) updateObj.environmentName = updateData.environmentName;
      if (updateData.managementUrl !== undefined) updateObj.managementUrl = updateData.managementUrl;
      if (updateData.messengerUrl !== undefined) updateObj.messengerUrl = updateData.messengerUrl;

      const result = await this.chatwootStorage.updateInboxBridge(new ObjectId(inboxBridgeId), updateObj);

      if (!result) {
        this.logger.warn(`Chatwoot inbox not found for update: ${inboxBridgeId} for tenant: ${tenantId}`);
        return null;
      }

      return this.findOneChatwootInboxBridge(inboxBridgeId, tenantId);
    } catch (error) {
      this.logger.error('Failed to update Chatwoot inbox {*}', { inboxBridgeId, error });
      throw error;
    }
  }

  async findChatwootInboxBridgesByBusinessEntityId(businessEntityId: string, tenantId: ObjectId): Promise<ExternalChatwootInboxBridge[]> {
    this.logger.info(`Finding Chatwoot inboxes for business entity: ${businessEntityId} in tenant: ${tenantId}`);

    try {
      const inboxBridges = await this.chatwootStorage.findInboxBridgesByBusinessEntityId(new ObjectId(businessEntityId), tenantId);

      this.logger.info(`Successfully retrieved ${inboxBridges.length} Chatwoot inboxes for business entity: ${businessEntityId}`);
      return inboxBridges.map(inboxBridge => ExternalChatwootInboxBridgeSchema.parse(inboxBridge));
    } catch (error) {
      this.logger.error('Failed to find Chatwoot inboxes for business entity {*}', { businessEntityId, error });
      throw error;
    }
  }

  async findActiveChatwootInboxBridges(tenantId: ObjectId): Promise<ExternalChatwootInboxBridge[]> {
    this.logger.info(`Finding active Chatwoot inboxes for tenant: ${tenantId}`);

    try {
      const inboxBridges = await this.chatwootStorage.findInboxBridgesByTenant(tenantId);

      this.logger.info(`Successfully retrieved ${inboxBridges.length} active Chatwoot inboxes for tenant: ${tenantId}`);
      return inboxBridges.map(inboxBridge => ExternalChatwootInboxBridgeSchema.parse(inboxBridge));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      this.logger.error('Failed to find active Chatwoot inboxes for tenant {*}', { tenantId, error: message, stack });
      throw error;
    }
  }
}
