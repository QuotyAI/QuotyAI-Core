import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { QuotyAIMongoDb } from '../config/database.config.js';
import { TenantDoc, UserDoc, UserTenantDoc } from '../collections/users-tenants.collections.js';
import { Country } from '../handbooks/countries.handbook.js';

// ── Domain Types ─────────────────────────────────────────

export interface Tenant {
  _id: ObjectId;
  name: string;
  description?: string;
  countryCode?: Country;
  preferredTimezone?: string;
  teamLanguageCode?: string;
  encryptedDek?: string;
  createdBy: ObjectId;
  createdAt: Date;
  updatedAt?: Date;
  deletedAt?: Date;
}

export interface User {
  _id: ObjectId;
  firebaseId: string;
  email: string;
  role?: string;
  selectedTenantId: ObjectId;
  isActive: boolean;
  createdAt: Date;
  updatedAt?: Date;
  deletedAt?: Date;
}

export interface UserTenant {
  _id: ObjectId;
  userId: ObjectId;
  tenantId: ObjectId;
  role: 'admin' | 'member';
  assignedAt: Date;
  deletedAt?: Date;
}

// ── Input Types ──────────────────────────────────────────

export interface CreateTenantInput {
  name: string;
  description?: string;
  countryCode?: Country;
  preferredTimezone?: string;
  teamLanguageCode?: string;
  createdByUserId: ObjectId;
}

export interface UpdateTenantNameInput {
  tenantId: ObjectId;
  name: string;
}

export interface UpdateTenantDescriptionInput {
  tenantId: ObjectId;
  description: string;
}

export interface UpdateTenantCountryCodeInput {
  tenantId: ObjectId;
  countryCode: Country;
}

export interface UpdateTenantTeamLanguageCodeInput {
  tenantId: ObjectId;
  teamLanguageCode: string;
}

export interface UpdateTenantBasicInfoInput {
  tenantId: ObjectId;
  name?: string;
  description?: string;
  countryCode?: Country;
}

export interface UpdateTenantDekInput {
  tenantId: ObjectId;
  encryptedDek: string;
}

export interface UpdateTenantSubscriptionInput {
  tenantId: ObjectId;
  subscriptionData: Record<string, unknown>;
}

export interface CreateUserInput {
  firebaseId: string;
  email: string;
  role?: string;
  selectedTenantId?: ObjectId;
}

export interface UpdateUserSelectedTenantInput {
  firebaseId: string;
  selectedTenantId: ObjectId;
}

export interface AssignUserToTenantInput {
  userId: ObjectId;
  tenantId: ObjectId;
  role?: 'admin' | 'member';
}

// ── Storage ──────────────────────────────────────────────

@injectable()
export class TenantStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  // ── Tenants ───────────────────────────────────────────

  async createTenant(input: CreateTenantInput): Promise<Tenant> {
    const now = new Date();
    const doc: TenantDoc = {
      _id: new ObjectId(),
      name: input.name,
      description: input.description,
      countryCode: input.countryCode,
      preferredTimezone: input.preferredTimezone,
      teamLanguageCode: input.teamLanguageCode,
      createdBy: input.createdByUserId,
      createdAt: now,
      updatedAt: now,
    };
    await this.db.tenantsCollection.insertOne(doc);
    return this.toTenantDomain(doc);
  }

  async getTenantById(tenantId: ObjectId): Promise<Tenant | null> {
    const doc = await this.db.tenantsCollection.findOne({ _id: tenantId, deletedAt: { $exists: false } });
    return doc ? this.toTenantDomain(doc) : null;
  }

  async getAllTenants(): Promise<Tenant[]> {
    const docs = await this.db.tenantsCollection.find({ deletedAt: { $exists: false } }).toArray();
    return docs.map(this.toTenantDomain);
  }

  async updateTenantName(input: UpdateTenantNameInput): Promise<Tenant | null> {
    const result = await this.db.tenantsCollection.findOneAndUpdate(
      { _id: input.tenantId, deletedAt: { $exists: false } },
      { $set: { name: input.name, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    return result ? this.toTenantDomain(result) : null;
  }

  async updateTenantDescription(input: UpdateTenantDescriptionInput): Promise<Tenant | null> {
    const result = await this.db.tenantsCollection.findOneAndUpdate(
      { _id: input.tenantId, deletedAt: { $exists: false } },
      { $set: { description: input.description, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    return result ? this.toTenantDomain(result) : null;
  }

  async updateTenantCountryCode(input: UpdateTenantCountryCodeInput): Promise<Tenant | null> {
    const result = await this.db.tenantsCollection.findOneAndUpdate(
      { _id: input.tenantId, deletedAt: { $exists: false } },
      { $set: { countryCode: input.countryCode, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    return result ? this.toTenantDomain(result) : null;
  }

  async updateTenantTeamLanguageCode(input: UpdateTenantTeamLanguageCodeInput): Promise<Tenant | null> {
    const result = await this.db.tenantsCollection.findOneAndUpdate(
      { _id: input.tenantId, deletedAt: { $exists: false } },
      { $set: { teamLanguageCode: input.teamLanguageCode, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    return result ? this.toTenantDomain(result) : null;
  }

  async updateTenantBasicInfo(input: UpdateTenantBasicInfoInput): Promise<Tenant | null> {
    const updateFields: Record<string, unknown> = { updatedAt: new Date() };
    if (input.name !== undefined) updateFields.name = input.name;
    if (input.description !== undefined) updateFields.description = input.description;
    if (input.countryCode !== undefined) updateFields.countryCode = input.countryCode;
    const result = await this.db.tenantsCollection.findOneAndUpdate(
      { _id: input.tenantId, deletedAt: { $exists: false } },
      { $set: updateFields },
      { returnDocument: 'after' },
    );
    return result ? this.toTenantDomain(result) : null;
  }

  async updateTenantSubscription(input: UpdateTenantSubscriptionInput): Promise<Tenant | null> {
    const result = await this.db.tenantsCollection.findOneAndUpdate(
      { _id: input.tenantId, deletedAt: { $exists: false } },
      { $set: { ...input.subscriptionData, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    return result ? this.toTenantDomain(result) : null;
  }

  async updateTenantDek(input: UpdateTenantDekInput): Promise<void> {
    await this.db.tenantsCollection.updateOne(
      { _id: input.tenantId },
      { $set: { encryptedDek: input.encryptedDek, updatedAt: new Date() } },
    );
  }

  async deleteTenant(tenantId: ObjectId): Promise<boolean> {
    const result = await this.db.tenantsCollection.updateOne(
      { _id: tenantId, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async deleteTenantCascade(tenantId: ObjectId): Promise<boolean> {
    const result = await this.db.tenantsCollection.updateOne(
      { _id: tenantId, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date() } },
    );
    await this.db.userTenantsCollection.updateMany(
      { tenantId, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async findTenantByChatwootAccountId(chatwootAccountId: string): Promise<TenantDoc | null> {
    return this.db.tenantsCollection.findOne({
      'chatwootConfiguration.accountId': chatwootAccountId,
      deletedAt: { $exists: false },
    });
  }

  async deleteTenantInternalChatwootAccount(tenantId: ObjectId): Promise<boolean> {
    const result = await this.db.tenantsCollection.updateOne(
      { _id: tenantId },
      { $unset: { internalChatwootAccount: '' } },
    );
    return result.modifiedCount > 0;
  }

  // ── Users ─────────────────────────────────────────────

  async createUser(input: CreateUserInput): Promise<User> {
    const now = new Date();
    const doc: UserDoc = {
      _id: new ObjectId(),
      firebaseId: input.firebaseId,
      email: input.email,
      role: input.role,
      selectedTenantId: input.selectedTenantId ?? new ObjectId(),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    await this.db.usersCollection.insertOne(doc);
    return this.toUserDomain(doc);
  }

  async getUserById(userId: ObjectId): Promise<User | null> {
    const doc = await this.db.usersCollection.findOne({ _id: userId, deletedAt: { $exists: false } });
    return doc ? this.toUserDomain(doc) : null;
  }

  async getUserByFirebaseId(firebaseId: string): Promise<User | null> {
    const doc = await this.db.usersCollection.findOne({ firebaseId, deletedAt: { $exists: false } });
    return doc ? this.toUserDomain(doc) : null;
  }

  async updateUser(userId: ObjectId, updateData: Partial<Omit<User, '_id' | 'createdAt' | 'deletedAt'>>): Promise<User | null> {
    const result = await this.db.usersCollection.findOneAndUpdate(
      { _id: userId, deletedAt: { $exists: false } },
      { $set: { ...updateData, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    return result ? this.toUserDomain(result) : null;
  }

  async updateUserSelectedTenant(input: UpdateUserSelectedTenantInput): Promise<User | null> {
    const result = await this.db.usersCollection.findOneAndUpdate(
      { firebaseId: input.firebaseId, deletedAt: { $exists: false } },
      { $set: { selectedTenantId: input.selectedTenantId, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    return result ? this.toUserDomain(result) : null;
  }

  async ensureUserExists(input: CreateUserInput): Promise<User> {
    const existing = await this.getUserByFirebaseId(input.firebaseId);
    if (existing) return existing;
    return this.createUser(input);
  }

  // ── User-Tenant Assignments ───────────────────────────

  async assignUserToTenant(input: AssignUserToTenantInput): Promise<UserTenant> {
    const doc: UserTenantDoc = {
      _id: new ObjectId(),
      userId: input.userId,
      tenantId: input.tenantId,
      role: input.role || 'member',
      assignedAt: new Date(),
    };
    await this.db.userTenantsCollection.insertOne(doc);
    return this.toUserTenantDomain(doc);
  }

  async removeUserFromTenant(userId: ObjectId, tenantId: ObjectId): Promise<boolean> {
    const result = await this.db.userTenantsCollection.updateOne(
      { userId, tenantId, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async getTenantUsers(tenantId: ObjectId): Promise<User[]> {
    const assignments = await this.db.userTenantsCollection.find({
      tenantId,
      deletedAt: { $exists: false },
    }).toArray();
    const userIds = assignments.map((a) => a.userId);
    if (userIds.length === 0) return [];
    const users = await this.db.usersCollection.find({
      _id: { $in: userIds },
      deletedAt: { $exists: false },
    }).toArray();
    return users.map(this.toUserDomain);
  }

  async getUserTenants(userId: ObjectId): Promise<Tenant[]> {
    const assignments = await this.db.userTenantsCollection.find({
      userId,
      deletedAt: { $exists: false },
    }).toArray();
    const tenantIds = assignments.map((a) => a.tenantId);
    if (tenantIds.length === 0) return [];
    const tenants = await this.db.tenantsCollection.find({
      _id: { $in: tenantIds },
      deletedAt: { $exists: false },
    }).toArray();
    return tenants.map(this.toTenantDomain);
  }

  async getUserTenantRole(userId: ObjectId, tenantId: ObjectId): Promise<UserTenant | null> {
    const doc = await this.db.userTenantsCollection.findOne({
      userId,
      tenantId,
      deletedAt: { $exists: false },
    });
    return doc ? this.toUserTenantDomain(doc) : null;
  }

  async updateUserTenantRole(userId: ObjectId, tenantId: ObjectId, role: 'admin' | 'member'): Promise<boolean> {
    const result = await this.db.userTenantsCollection.updateOne(
      { userId, tenantId, deletedAt: { $exists: false } },
      { $set: { role } },
    );
    return result.modifiedCount > 0;
  }

  // ── Domain Mappers ────────────────────────────────────

  private toTenantDomain(doc: TenantDoc): Tenant {
    return {
      _id: doc._id,
      name: doc.name,
      description: doc.description,
      countryCode: doc.countryCode,
      preferredTimezone: doc.preferredTimezone,
      teamLanguageCode: doc.teamLanguageCode,
      encryptedDek: doc.encryptedDek,
      createdBy: doc.createdBy,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      deletedAt: doc.deletedAt,
    };
  }

  private toUserDomain(doc: UserDoc): User {
    return {
      _id: doc._id,
      firebaseId: doc.firebaseId,
      email: doc.email,
      role: doc.role,
      selectedTenantId: doc.selectedTenantId,
      isActive: doc.isActive,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      deletedAt: doc.deletedAt,
    };
  }

  private toUserTenantDomain(doc: UserTenantDoc): UserTenant {
    return {
      _id: doc._id,
      userId: doc.userId,
      tenantId: doc.tenantId,
      role: doc.role,
      assignedAt: doc.assignedAt,
      deletedAt: doc.deletedAt,
    };
  }
}
