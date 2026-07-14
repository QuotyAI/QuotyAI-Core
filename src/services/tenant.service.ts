import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { TenantStorage, Tenant, User, UserTenant, CreateTenantInput, CreateUserInput, UpdateTenantNameInput, UpdateTenantDescriptionInput, UpdateTenantCountryCodeInput, UpdateTenantTeamLanguageCodeInput, UpdateTenantBasicInfoInput, UpdateTenantSubscriptionInput, AssignUserToTenantInput } from '../storage/tenant-storage.js';
import { CrossTenantAnalyticalEventType } from '../schemas/enums.schema.js';
import { CrossTenantAnalyticalEventService } from './cross-tenant-analytical-event.service.js';
import { TenantError, TenantErrorCode } from '../errors/tenant.error.js';

interface CachedUserTenants {
  tenants: Tenant[];
  timestamp: number;
}

@injectable()
export class TenantService {
  private readonly cache = new Map<string, CachedUserTenants>();
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  constructor(
    private readonly tenantStorage: TenantStorage,
    private readonly analyticalEventService: CrossTenantAnalyticalEventService
  ) {}

  // Cache methods
  async getUserTenantsCached(userId: string): Promise<Tenant[]> {
    const now = Date.now();
    const cached = this.cache.get(userId);

    if (cached && (now - cached.timestamp) < this.CACHE_TTL) {
      return cached.tenants;
    }

    // Cache miss or expired, fetch from database
    const tenants = await this.tenantStorage.getUserTenants(new ObjectId(userId));

    // Cache the result
    this.cache.set(userId, {
      tenants,
      timestamp: now
    });

    return tenants;
  }

  invalidateUserCache(userId: string): void {
    this.cache.delete(userId);
  }

  async invalidateTenantCache(tenantId: ObjectId): Promise<void> {
    // Get all users for the tenant and invalidate their caches
    const users = await this.tenantStorage.getTenantUsers(tenantId);
    users.forEach(user => {
      if (user._id) {
        this.invalidateUserCache(user._id.toString());
      }
    });
  }

  // Tenant operations
  async createTenant(input: CreateTenantInput): Promise<Tenant> {
    // Check if user has already created 3 or more tenants
    const allTenants = await this.tenantStorage.getAllTenants();
    const userCreatedTenants = allTenants.filter(t => t.createdBy.toString() === input.createdByUserId.toString()).length;

    if (userCreatedTenants >= 3) {
      throw new TenantError(
        TenantErrorCode.TENANT_LIMIT_EXCEEDED,
        'Tenant limit exceeded',
        `You have reached the maximum limit of 3 business accounts. Please delete an existing account before creating a new one.`
      );
    }

    return this.tenantStorage.createTenant(input);
  }

  async createTenantWithAssignment(
    input: CreateTenantInput,
    role: 'admin' | 'member' = 'admin'
  ): Promise<Tenant> {
    const tenant = await this.createTenant(input);
    try {
      await this.assignUserToTenant({
        userId: input.createdByUserId,
        tenantId: tenant._id,
        role,
      });
    } catch (error) {
      await this.tenantStorage.deleteTenant(tenant._id);
      throw error;
    }
    return tenant;
  }

  async updateTenantName(input: UpdateTenantNameInput): Promise<Tenant | null> {
    const result = await this.tenantStorage.updateTenantName(input);
    if (result) {
      await this.invalidateTenantCache(input.tenantId);
    }
    return result;
  }

  async updateTenantDescription(input: UpdateTenantDescriptionInput): Promise<Tenant | null> {
    const result = await this.tenantStorage.updateTenantDescription(input);
    if (result) {
      await this.invalidateTenantCache(input.tenantId);
    }
    return result;
  }

  async updateTenantCountryCode(input: UpdateTenantCountryCodeInput): Promise<Tenant | null> {
    const result = await this.tenantStorage.updateTenantCountryCode(input);
    if (result) {
      await this.invalidateTenantCache(input.tenantId);
    }
    return result;
  }

  async updateTenantTeamLanguageCode(input: UpdateTenantTeamLanguageCodeInput): Promise<Tenant | null> {
    const result = await this.tenantStorage.updateTenantTeamLanguageCode(input);
    if (result) {
      await this.invalidateTenantCache(input.tenantId);
    }
    return result;
  }

  async updateTenantBasicInfo(input: UpdateTenantBasicInfoInput): Promise<Tenant | null> {
    const result = await this.tenantStorage.updateTenantBasicInfo(input);
    if (result) {
      await this.invalidateTenantCache(input.tenantId);

      // Emit tenant updated event
      const updatedFields: string[] = [];
      if (input.name !== undefined) updatedFields.push('name');
      if (input.description !== undefined) updatedFields.push('description');
      if (input.countryCode !== undefined) updatedFields.push('countryCode');

      this.analyticalEventService.createEvent(
        CrossTenantAnalyticalEventType.TENANT_UPDATED,
        { updatedFields },
        input.tenantId
      );
    }
    return result;
  }

  async updateTenantSubscription(input: UpdateTenantSubscriptionInput): Promise<Tenant | null> {
    // Convert date strings to Date objects
    const subscriptionUpdate: Record<string, unknown> = {
      ...((input.subscriptionData?.subscription as Record<string, unknown>) || {})
    };
    if (subscriptionUpdate.startDate) {
      subscriptionUpdate.startDate = new Date(subscriptionUpdate.startDate as string);
    }
    if (subscriptionUpdate.endDate) {
      subscriptionUpdate.endDate = new Date(subscriptionUpdate.endDate as string);
    }

    const result = await this.tenantStorage.updateTenantSubscription({
      tenantId: input.tenantId,
      subscriptionData: { subscription: subscriptionUpdate }
    });
    if (result) {
      await this.invalidateTenantCache(input.tenantId);
    }
    return result;
  }

  async deleteTenant(tenantId: ObjectId): Promise<boolean> {
    const result = await this.tenantStorage.deleteTenant(tenantId);
    if (result) {
      await this.invalidateTenantCache(tenantId);
    }
    return result;
  }

  async deleteTenantCascade(tenantId: ObjectId): Promise<boolean> {
    const result = await this.tenantStorage.deleteTenantCascade(tenantId);
    if (result) {
      await this.invalidateTenantCache(tenantId);
    }
    return result;
  }

  // User operations
  async createUser(input: CreateUserInput): Promise<User> {
    const user = await this.tenantStorage.createUser(input);

    // Emit user signed up event
    this.analyticalEventService.createEvent(
      CrossTenantAnalyticalEventType.USER_SIGNED_UP,
      {
        userId: user._id.toString(),
        email: user.email,
      },
      user.selectedTenantId,
      user._id
    );

    return user;
  }

  // User-Tenant relationship operations
  async assignUserToTenant(input: AssignUserToTenantInput): Promise<UserTenant> {
    // Check if relationship already exists
    const existing = await this.tenantStorage.getUserTenantRole(input.userId, input.tenantId);
    if (existing) {
      throw new Error('User is already assigned to this tenant');
    }

    // Check if user is already a member of 3 or more tenants
    const userTenants = await this.tenantStorage.getUserTenants(input.userId);
    if (userTenants.length >= 3) {
      throw new Error('User cannot be a member of more than 3 tenants');
    }

    const userTenant = await this.tenantStorage.assignUserToTenant(input);

    // Invalidate cache for the user
    this.invalidateUserCache(input.userId.toString());

    // Emit user invited event
    const invitedUser = await this.tenantStorage.getUserById(input.userId);
    if (invitedUser) {
      this.analyticalEventService.createEvent(
        CrossTenantAnalyticalEventType.USER_INVITED,
        {
          invitedUserId: input.userId.toString(),
          email: invitedUser.email
        },
        input.tenantId
      );
    }

    return userTenant;
  }

  async removeUserFromTenant(userId: string, tenantId: ObjectId): Promise<boolean> {
    const result = await this.tenantStorage.removeUserFromTenant(new ObjectId(userId), tenantId);
    if (result) {
      this.invalidateUserCache(userId);
    }
    return result;
  }
}
