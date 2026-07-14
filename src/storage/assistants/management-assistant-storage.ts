import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { QuotyAIMongoDb } from '../../config/database.config.js';
import { ManagementAssistantDoc } from '../../collections/assistants.collections.js';

export interface CreateManagementAssistantInput {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  name: string;
  description?: string;
  preferredLanguageCode?: string;
  isActive: boolean;
  managementConfigSnapshot?: any;
  notificationSettings?: any;
}

@injectable()
export class ManagementAssistantStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  async createManagementAssistant(input: CreateManagementAssistantInput): Promise<ManagementAssistantDoc> {
    const doc: ManagementAssistantDoc = {
      _id: new ObjectId(),
      tenantId: input.tenantId,
      businessEntityId: input.businessEntityId,
      name: input.name,
      description: input.description,
      preferredLanguageCode: input.preferredLanguageCode,
      isActive: input.isActive,
      managementConfigSnapshot: input.managementConfigSnapshot,
      notificationSettings: input.notificationSettings,
      createdAt: new Date(),
    };
    await this.db.managementAssistantsCollection.insertOne(doc);
    return doc;
  }

  async findManagementAssistantById(id: ObjectId): Promise<ManagementAssistantDoc | null> {
    return this.db.managementAssistantsCollection.findOne({ _id: id, deletedAt: { $exists: false } });
  }

  async findManagementAssistantsByTenant(tenantId: ObjectId): Promise<ManagementAssistantDoc[]> {
    return this.db.managementAssistantsCollection
      .find({ tenantId, deletedAt: { $exists: false } })
      .toArray();
  }

  async findManagementAssistantByBusinessEntityId(businessEntityId: ObjectId, tenantId: ObjectId): Promise<ManagementAssistantDoc | null> {
    return this.db.managementAssistantsCollection.findOne({
      businessEntityId,
      tenantId,
      deletedAt: { $exists: false },
    });
  }

  async findManagementAssistantByEmail(email: string): Promise<ManagementAssistantDoc | null> {
    return this.db.managementAssistantsCollection.findOne({
      'notificationSettings.email': email,
      deletedAt: { $exists: false },
    });
  }

  async updateManagementAssistant(id: ObjectId, updates: Partial<ManagementAssistantDoc>): Promise<ManagementAssistantDoc | null> {
    return this.db.managementAssistantsCollection.findOneAndUpdate(
      { _id: id, deletedAt: { $exists: false } },
      { $set: { ...updates, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
  }

  async deleteManagementAssistant(id: ObjectId): Promise<boolean> {
    const result = await this.db.managementAssistantsCollection.updateOne(
      { _id: id, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }
}
