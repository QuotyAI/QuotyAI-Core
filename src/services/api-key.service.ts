import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { injectable } from 'tsyringe';
import { ApiKeyStorage, ApiKey } from '../storage/api-key-storage.js';
import { CrossTenantAnalyticalEventType } from '../schemas/enums.schema.js';
import { CrossTenantAnalyticalEventService } from './cross-tenant-analytical-event.service.js';

@injectable()
export class ApiKeyService {
  private readonly logger = getLogger(ApiKeyService.name);

  constructor(
    private readonly apiKeyStorage: ApiKeyStorage,
    private readonly analyticalEventService: CrossTenantAnalyticalEventService
  ) {
    this.logger.info('ApiKeyService initialized');
  }

  async createApiKey(tenantId: ObjectId, name: string, expiresAt?: Date): Promise<{ key: string; apiKey: ApiKey }> {
    const { rawKey, apiKey } = await this.apiKeyStorage.createApiKey({
      tenantId,
      apiKeyName: name,
      expiresAt,
    });

    this.logger.info(`Created API key: ${name} for tenant: ${tenantId}`);
    
    // Emit analytical event
    this.analyticalEventService.createEvent(
      CrossTenantAnalyticalEventType.API_KEY_CREATED,
      {
        apiKeyId: apiKey._id.toString(),
        name: apiKey.name,
      },
      tenantId
    );

    return { key: rawKey, apiKey };
  }

  async findApiKeys(tenantId: ObjectId): Promise<ApiKey[]> {
    const apiKeys = await this.apiKeyStorage.findApiKeysByTenant(tenantId);
    this.logger.info(`Found ${apiKeys.length} API keys for tenant: ${tenantId}`);
    return apiKeys;
  }

  async findOneApiKey(id: string, tenantId: ObjectId): Promise<ApiKey | null> {
    const apiKey = await this.apiKeyStorage.findApiKeyById({
      apiKeyId: new ObjectId(id),
      tenantId: new ObjectId(tenantId),
    });
    if (apiKey) {
      this.logger.info(`Found API key: ${apiKey.name} (${id})`);
    } else {
      this.logger.warn(`API key not found: ${id} for tenant: ${tenantId}`);
    }
    return apiKey;
  }

  async updateApiKey(id: string, tenantId: ObjectId, updateData: Partial<Pick<ApiKey, 'name' | 'isActive' | 'expiresAt'>>): Promise<ApiKey | null> {
    const updatedApiKey = await this.apiKeyStorage.updateApiKey({
      apiKeyId: new ObjectId(id),
      tenantId: new ObjectId(tenantId),
      ...updateData,
    });

    if (updatedApiKey) {
      this.logger.info(`Updated API key: ${updatedApiKey.name} (${id})`);
    } else {
      this.logger.warn(`API key not found after update: ${id} for tenant: ${tenantId}`);
    }

    return updatedApiKey;
  }

  async deleteApiKey(id: string, tenantId: ObjectId): Promise<boolean> {
    const deleted = await this.apiKeyStorage.deleteApiKey({
      apiKeyId: new ObjectId(id),
      tenantId: new ObjectId(tenantId),
    });

    if (deleted) {
      this.logger.info(`Soft deleted API key: ${id}`);
    } else {
      this.logger.warn(`API key not found for deletion: ${id} for tenant: ${tenantId}`);
    }

    return deleted;
  }

  async validateApiKey(hashedToken: string): Promise<ApiKey | null> {
    const apiKey = await this.apiKeyStorage.validateApiKey(hashedToken);
    if (apiKey) {
      this.logger.info(`Validated API key: ${apiKey.name}`);
    } else {
      this.logger.debug(`validateApiKey token=${hashedToken} not found`);
    }
    return apiKey;
  }

  private hashToken(token: string): string {
    const { createHash } = require('crypto');
    return createHash('sha256').update(token).digest('hex');
  }
}
