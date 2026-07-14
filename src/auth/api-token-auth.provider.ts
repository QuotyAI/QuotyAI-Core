import { injectable } from 'tsyringe';
import { AuthProvider, AuthUser, ApiKeyResponse } from './auth-provider.interface.js';
import { ApiKeyService } from '../services/api-key.service.js';
import { ObjectId } from 'mongodb';

@injectable()
export class ApiTokenAuthProvider implements AuthProvider {
  name = 'api-token';

  constructor(private readonly apiKeyService: ApiKeyService) {}

  async verifyToken(token: string): Promise<AuthUser> {
    const apiKey = await this.apiKeyService.validateApiKey(token);

    if (!apiKey) {
      throw new Error('Invalid API token');
    } else {
    }

    if (!apiKey.tenantId) {
      throw new Error('ApiKey has no tenantId');
    }

    return {
      externalId: apiKey._id!.toString(),
      tenantId: apiKey.tenantId,
      email: `api-key-${apiKey._id}@tenant-${apiKey.tenantId}`,
      emailVerified: true, // API keys are pre-verified
      provider: 'api-token',
      role: 'api-user', // API tokens have limited permissions
    };
  }

  async getUserById(id: string): Promise<AuthUser | null> {
    // For API tokens, we need to find the API key by ID and then get the tenant
    // This is a bit tricky since we don't have tenant context here
    // We'll need to search across all tenants (not ideal but necessary for this auth pattern)
    // In a real implementation, you might want to cache this or store tenant info differently

    // For now, we'll return null since this method is not typically used for API tokens
    // The verifyToken method is the primary one used
    return null;
  }

  // Method to create a new API key (for admin use)
  async createApiKey(tenantId: ObjectId, name: string, expiresAt?: Date): Promise<ApiKeyResponse> {
    return this.apiKeyService.createApiKey(tenantId, name, expiresAt);
  }
}
