import { injectable } from 'tsyringe';
import { ObjectId, Filter } from 'mongodb';
import { QuotyAIMongoDb } from '../../config/database.config.js';
import {
  BusinessEntityDoc,
  BusinessEntityReceiptDoc,
  BusinessEntityAttachmentFileDoc,
  BusinessEntityIntegrationDoc,
  BusinessEntitySocialMediaDataDoc,
} from '../../collections/businesses.collections.js';

export type { BusinessEntityDoc } from '../../collections/businesses.collections.js';
import { SocialMediaPlatform } from '../../schemas/enums.schema.js';

@injectable()
export class BusinessStorage {
  constructor(private readonly db: QuotyAIMongoDb) {}

  // ── Collection Accessors ────────────────────────────────

  private get businessEntitiesCollection() {
    return this.db.businessEntitiesCollection;
  }

  private get receiptsCollection() {
    return this.db.businessEntityReceiptsCollection;
  }

  private get attachmentsCollection() {
    return this.db.businessEntityAttachmentsCollection;
  }

  private get integrationsCollection() {
    return this.db.businessEntityIntegrationsCollection;
  }

  // ── Shared Filter Helpers ───────────────────────────────

  private getActiveBusinessEntityFilter(
    businessEntityTenantId: ObjectId,
  ): Filter<BusinessEntityDoc> {
    return {
      deletedAt: { $exists: false },
      tenantId: businessEntityTenantId,
    };
  }

  private getActiveReceiptFilter(
    receiptTenantId: ObjectId,
  ): Filter<BusinessEntityReceiptDoc> {
    return {
      deletedAt: { $exists: false },
      tenantId: receiptTenantId,
    };
  }

  private getActiveAttachmentFilter(): Filter<BusinessEntityAttachmentFileDoc> {
    return { deletedAt: { $exists: false } };
  }

  // ═════════════════════════════════════════════════════════
  //  BUSINESS ENTITIES
  // ═════════════════════════════════════════════════════════

  async createBusinessEntity(
    businessEntityTenantId: ObjectId,
    createInput: Omit<BusinessEntityDoc, '_id' | 'tenantId' | 'createdAt'>,
  ): Promise<BusinessEntityDoc> {
    const businessEntity: BusinessEntityDoc = {
      ...createInput,
      _id: new ObjectId(),
      tenantId: businessEntityTenantId,
      createdAt: new Date(),
    };

    await this.businessEntitiesCollection.insertOne(businessEntity);
    return businessEntity;
  }

  async getBusinessEntityById(
    businessEntityTenantId: ObjectId,
    businessEntityId: ObjectId,
  ): Promise<BusinessEntityDoc | null> {
    return this.businessEntitiesCollection.findOne({
      _id: businessEntityId,
      ...this.getActiveBusinessEntityFilter(businessEntityTenantId),
    });
  }

  async getBusinessEntitiesByTenant(
    businessEntityTenantId: ObjectId,
  ): Promise<BusinessEntityDoc[]> {
    return this.businessEntitiesCollection
      .find(this.getActiveBusinessEntityFilter(businessEntityTenantId))
      .sort({ createdAt: -1 })
      .toArray();
  }

  async findBusinessEntityByName(
    businessEntityTenantId: ObjectId,
    businessEntityName: string,
  ): Promise<BusinessEntityDoc | null> {
    return this.businessEntitiesCollection.findOne({
      ...this.getActiveBusinessEntityFilter(businessEntityTenantId),
      name: { $regex: `^${businessEntityName}$`, $options: 'i' },
    });
  }

  async searchBusinessEntities(
    businessEntityTenantId: ObjectId,
    searchBusinessEntityTerm: string,
  ): Promise<BusinessEntityDoc[]> {
    return this.businessEntitiesCollection
      .find({
        $and: [
          this.getActiveBusinessEntityFilter(businessEntityTenantId),
          {
            $or: [
              { name: { $regex: searchBusinessEntityTerm, $options: 'i' } },
              { category: { $regex: searchBusinessEntityTerm, $options: 'i' } },
            ],
          },
        ],
      })
      .sort({ name: 1 })
      .toArray();
  }

  async getBusinessEntitiesByIndustry(
    businessEntityTenantId: ObjectId,
    businessEntityPrimaryIndustry: string,
  ): Promise<BusinessEntityDoc[]> {
    return this.businessEntitiesCollection
      .aggregate([
        {
          $match: {
            ...this.getActiveBusinessEntityFilter(businessEntityTenantId),
            primaryIndustry: businessEntityPrimaryIndustry,
          },
        },
        { $sort: { name: 1 } },
      ])
      .toArray() as Promise<BusinessEntityDoc[]>;
  }

  async getBusinessEntitiesByCategory(
    businessEntityTenantId: ObjectId,
    businessEntityCategory: string,
  ): Promise<BusinessEntityDoc[]> {
    return this.businessEntitiesCollection
      .find({
        ...this.getActiveBusinessEntityFilter(businessEntityTenantId),
        categories: { $regex: businessEntityCategory, $options: 'i' },
      })
      .sort({ name: 1 })
      .toArray();
  }

  async updateBusinessEntityName(
    businessEntityTenantId: ObjectId,
    businessEntityId: ObjectId,
    updatedBusinessEntityName: string,
  ): Promise<BusinessEntityDoc | null> {
    return this.businessEntitiesCollection.findOneAndUpdate(
      {
        _id: new ObjectId(businessEntityId),
        ...this.getActiveBusinessEntityFilter(businessEntityTenantId),
      },
      {
        $set: {
          name: updatedBusinessEntityName,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
  }

  async updateBusinessEntityIndustries(
    businessEntityTenantId: ObjectId,
    businessEntityId: ObjectId,
    updatedBusinessEntityPrimaryIndustry: any,
    updatedBusinessEntitySecondaryIndustries: any[],
  ): Promise<BusinessEntityDoc | null> {
    return this.businessEntitiesCollection.findOneAndUpdate(
      {
        _id: new ObjectId(businessEntityId),
        ...this.getActiveBusinessEntityFilter(businessEntityTenantId),
      },
      {
        $set: {
          primaryIndustry: updatedBusinessEntityPrimaryIndustry,
          secondaryIndustries: updatedBusinessEntitySecondaryIndustries,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
  }

  async updateBusinessEntityCurrencies(
    businessEntityTenantId: ObjectId,
    businessEntityId: ObjectId,
    updatedBusinessEntityCurrency: any,
  ): Promise<BusinessEntityDoc | null> {
    return this.businessEntitiesCollection.findOneAndUpdate(
      {
        _id: new ObjectId(businessEntityId),
        ...this.getActiveBusinessEntityFilter(businessEntityTenantId),
      },
      {
        $set: {
          currency: updatedBusinessEntityCurrency,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
  }

  async updateBusinessEntityTimezone(
    businessEntityTenantId: ObjectId,
    businessEntityId: ObjectId,
    updatedBusinessEntityTimezone: string,
  ): Promise<BusinessEntityDoc | null> {
    return this.businessEntitiesCollection.findOneAndUpdate(
      {
        _id: new ObjectId(businessEntityId),
        ...this.getActiveBusinessEntityFilter(businessEntityTenantId),
      },
      {
        $set: {
          timezone: updatedBusinessEntityTimezone,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
  }

  async updateBusinessEntityLanguages(
    businessEntityTenantId: ObjectId,
    businessEntityId: ObjectId,
    updatedBusinessEntityFactFilesPrimaryLanguageCode: any,
    updatedBusinessEntityFactFilesSecondaryLanguageCodes?: any[],
  ): Promise<BusinessEntityDoc | null> {
    return this.businessEntitiesCollection.findOneAndUpdate(
      {
        _id: new ObjectId(businessEntityId),
        ...this.getActiveBusinessEntityFilter(businessEntityTenantId),
      },
      {
        $set: {
          skillsPrimaryLanguageCode: updatedBusinessEntityFactFilesPrimaryLanguageCode,
          skillsSecondaryLanguageCodes: updatedBusinessEntityFactFilesSecondaryLanguageCodes,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
  }

  async updateBusinessEntityCustomAttributes(
    businessEntityTenantId: ObjectId,
    businessEntityId: ObjectId,
    updatedBusinessEntityAttributes: Record<string, unknown>,
  ): Promise<BusinessEntityDoc | null> {
    return this.businessEntitiesCollection.findOneAndUpdate(
      {
        _id: new ObjectId(businessEntityId),
        ...this.getActiveBusinessEntityFilter(businessEntityTenantId),
      },
      {
        $set: {
          customAttributes: updatedBusinessEntityAttributes,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
  }

  async updateBusinessEntitySalesAssistantQuickConfig(
    businessEntityTenantId: ObjectId,
    businessEntityId: ObjectId,
    updatedBusinessEntityQuickConfig: any,
  ): Promise<BusinessEntityDoc | null> {
    return this.businessEntitiesCollection.findOneAndUpdate(
      {
        _id: businessEntityId,
        ...this.getActiveBusinessEntityFilter(businessEntityTenantId),
      },
      {
        $set: {
          salesAssistantQuickConfig: updatedBusinessEntityQuickConfig,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
  }

  async updateBusinessEntityManagementConfig(
    businessEntityTenantId: ObjectId,
    businessEntityId: ObjectId,
    updatedBusinessEntityManagementConfig: any,
  ): Promise<BusinessEntityDoc | null> {
    return this.businessEntitiesCollection.findOneAndUpdate(
      {
        _id: new ObjectId(businessEntityId),
        ...this.getActiveBusinessEntityFilter(businessEntityTenantId),
      },
      {
        $set: {
          managementConfig: updatedBusinessEntityManagementConfig,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
  }

  async deleteBusinessEntity(
    businessEntityTenantId: ObjectId,
    businessEntityId: ObjectId,
  ): Promise<boolean> {
    const result = await this.businessEntitiesCollection.updateOne(
      {
        _id: new ObjectId(businessEntityId),
        ...this.getActiveBusinessEntityFilter(businessEntityTenantId),
      },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async ensureBusinessEntityExists(
    businessEntityTenantId: ObjectId,
    businessEntityName: string,
    additionalBusinessEntityData?: Record<string, unknown>,
  ): Promise<BusinessEntityDoc> {
    let businessEntity = await this.findBusinessEntityByName(
      businessEntityTenantId,
      businessEntityName,
    );

    if (!businessEntity) {
      businessEntity = await this.createBusinessEntity(businessEntityTenantId, {
        name: businessEntityName,
        ...additionalBusinessEntityData,
      } as any);
    }

    return businessEntity;
  }

  // ═════════════════════════════════════════════════════════
  //  RECEIPTS
  // ═════════════════════════════════════════════════════════

  async createReceipt(
    receiptTenantId: ObjectId,
    receiptData: any,
  ): Promise<BusinessEntityReceiptDoc> {
    const now = new Date();
    const createdReceipt: BusinessEntityReceiptDoc = {
      _id: new ObjectId(),
      tenantId: new ObjectId(receiptTenantId),
      businessEntityId: new ObjectId(receiptData.businessEntityId),
      receiptId: receiptData.receiptId,
      description: receiptData.description,
      type: receiptData.type || 'expense',
      totalAmount: receiptData.totalAmount,
      items: receiptData.items,
      vendorName: receiptData.vendorName,
      receiptDateTime: receiptData.receiptDateTime ? new Date(receiptData.receiptDateTime) : now,
      createdAt: now,
      updatedAt: now,
    };

    await this.receiptsCollection.insertOne(createdReceipt);
    return createdReceipt;
  }

  async getReceiptById(
    receiptTenantId: ObjectId,
    receiptId: ObjectId,
  ): Promise<BusinessEntityReceiptDoc | null> {
    const filter = this.getActiveReceiptFilter(receiptTenantId);
    filter._id = receiptId;
    return this.receiptsCollection.findOne(filter);
  }

  async findReceiptByChatwootMessageId(
    receiptTenantId: ObjectId,
    receiptChatwootMessageId: number,
  ): Promise<BusinessEntityReceiptDoc | null> {
    const filter = this.getActiveReceiptFilter(receiptTenantId);
    filter.chatwootMessageId = receiptChatwootMessageId;
    return this.receiptsCollection.findOne(filter);
  }

  async getReceiptsByTenant(
    receiptTenantId: ObjectId,
    receiptLimit: number = 50,
    receiptSkip: number = 0,
  ): Promise<BusinessEntityReceiptDoc[]> {
    const filter = this.getActiveReceiptFilter(receiptTenantId);
    return this.receiptsCollection
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(receiptLimit)
      .skip(receiptSkip)
      .toArray();
  }

  async getReceiptsByBusinessEntity(
    receiptTenantId: ObjectId,
    receiptBusinessEntityId: ObjectId,
    receiptLimit: number = 50,
  ): Promise<BusinessEntityReceiptDoc[]> {
    const filter = this.getActiveReceiptFilter(receiptTenantId);
    filter.businessEntityId = receiptBusinessEntityId;
    return this.receiptsCollection
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(receiptLimit)
      .toArray();
  }

  async updateReceipt(
    receiptTenantId: ObjectId,
    receiptId: ObjectId,
    receiptUpdateData: any,
  ): Promise<BusinessEntityReceiptDoc | null> {
    const filter = this.getActiveReceiptFilter(receiptTenantId);
    filter._id = receiptId;

    const updateFields: Record<string, unknown> = { updatedAt: new Date() };
    Object.assign(updateFields, receiptUpdateData);

    return this.receiptsCollection.findOneAndUpdate(
      filter,
      { $set: updateFields },
      { returnDocument: 'after' },
    );
  }

  async deleteReceipt(
    receiptTenantId: ObjectId,
    receiptId: ObjectId,
  ): Promise<boolean> {
    const filter = this.getActiveReceiptFilter(receiptTenantId);
    filter._id = receiptId;

    const result = await this.receiptsCollection.updateOne(filter, {
      $set: { deletedAt: new Date() },
    });
    return result.modifiedCount > 0;
  }

  async deleteAllReceiptsByBusinessEntity(
    receiptTenantId: ObjectId,
    receiptBusinessEntityId: string,
  ): Promise<number> {
    const filter = this.getActiveReceiptFilter(receiptTenantId);
    filter.businessEntityId = new ObjectId(receiptBusinessEntityId);

    const result = await this.receiptsCollection.updateMany(filter, {
      $set: { deletedAt: new Date() },
    });
    return result.modifiedCount;
  }

  // ═════════════════════════════════════════════════════════
  //  ATTACHMENTS
  // ═════════════════════════════════════════════════════════

  async createAttachment(
    attachmentTenantId: ObjectId,
    createAttachmentInput: any,
  ): Promise<BusinessEntityAttachmentFileDoc> {
    const attachment: BusinessEntityAttachmentFileDoc = {
      _id: new ObjectId(),
      tenantId: attachmentTenantId,
      businessEntityId: new ObjectId(createAttachmentInput.businessEntityId),
      filename: createAttachmentInput.filename,
      originalName: createAttachmentInput.originalName,
      mimeType: createAttachmentInput.mimeType,
      fileUrl: createAttachmentInput.fileUrl,
      previewUrl: createAttachmentInput.previewUrl,
      uploadedBy: createAttachmentInput.uploadedBy,
      uploadedAt: new Date(),
      lastUsedAt: new Date(),
    };

    const result = await this.attachmentsCollection.insertOne(attachment);
    const createdAttachment = await this.attachmentsCollection.findOne({
      _id: result.insertedId,
    });

    if (!createdAttachment) {
      throw new Error('Failed to create attachment record');
    }

    return createdAttachment;
  }

  async findAttachmentsByBusinessEntity(
    attachmentTenantId: ObjectId,
    attachmentBusinessEntityId: string,
  ): Promise<BusinessEntityAttachmentFileDoc[]> {
    return this.attachmentsCollection
      .find({
        tenantId: attachmentTenantId,
        businessEntityId: new ObjectId(attachmentBusinessEntityId),
        ...this.getActiveAttachmentFilter(),
      })
      .toArray();
  }

  async findAttachmentById(
    attachmentTenantId: ObjectId,
    attachmentId: string,
  ): Promise<BusinessEntityAttachmentFileDoc | null> {
    return this.attachmentsCollection.findOne({
      _id: new ObjectId(attachmentId),
      tenantId: attachmentTenantId,
      ...this.getActiveAttachmentFilter(),
    });
  }

  async getAttachmentsByTenant(
    attachmentTenantId: ObjectId,
    attachmentLimit: number = 50,
    attachmentSkip: number = 0,
  ): Promise<BusinessEntityAttachmentFileDoc[]> {
    return this.attachmentsCollection
      .find({
        tenantId: attachmentTenantId,
        ...this.getActiveAttachmentFilter(),
      })
      .sort({ uploadedAt: -1 })
      .skip(attachmentSkip)
      .limit(attachmentLimit)
      .toArray();
  }

  async updateAttachment(
    attachmentTenantId: ObjectId,
    attachmentId: string,
    attachmentUpdateData: any,
  ): Promise<BusinessEntityAttachmentFileDoc | null> {
    const updateFields: Record<string, unknown> = {
      lastUsedAt: new Date(),
    };

    if (attachmentUpdateData.businessEntityId) {
      updateFields.businessEntityId = new ObjectId(attachmentUpdateData.businessEntityId);
    }
    if (attachmentUpdateData.filename) {
      updateFields.filename = attachmentUpdateData.filename;
    }
    if (attachmentUpdateData.originalName) {
      updateFields.originalName = attachmentUpdateData.originalName;
    }
    if (attachmentUpdateData.uploadedBy) {
      updateFields.uploadedBy = attachmentUpdateData.uploadedBy;
    }

    return this.attachmentsCollection.findOneAndUpdate(
      {
        _id: new ObjectId(attachmentId),
        tenantId: attachmentTenantId,
        ...this.getActiveAttachmentFilter(),
      },
      { $set: updateFields },
      { returnDocument: 'after' },
    );
  }

  async updateAttachmentWithExtractedData(
    attachmentTenantId: ObjectId,
    attachmentId: ObjectId,
    attachmentExtractedData: any,
  ): Promise<boolean> {
    const result = await this.attachmentsCollection.updateOne(
      {
        _id: attachmentId,
        tenantId: attachmentTenantId,
        ...this.getActiveAttachmentFilter(),
      },
      {
        $set: {
          generatedName: attachmentExtractedData.name,
          generatedDescription: attachmentExtractedData.description,
          extractedFullText: attachmentExtractedData.fullText,
          extractedEntities: attachmentExtractedData.entities,
          extractedConfidence: attachmentExtractedData.confidence,
          lastUsedAt: new Date(),
        },
      },
    );
    return result.modifiedCount > 0;
  }

  async deleteAttachment(
    attachmentTenantId: ObjectId,
    attachmentId: string,
  ): Promise<boolean> {
    const result = await this.attachmentsCollection.updateOne(
      {
        _id: new ObjectId(attachmentId),
        tenantId: attachmentTenantId,
        ...this.getActiveAttachmentFilter(),
      },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  // ═════════════════════════════════════════════════════════
  //  INTEGRATIONS
  // ═════════════════════════════════════════════════════════

  async createIntegration(
    integrationBusinessEntityId: ObjectId,
    integrationData: any,
  ): Promise<BusinessEntityIntegrationDoc> {
    const newIntegration: BusinessEntityIntegrationDoc = {
      ...integrationData,
      businessEntityId: integrationBusinessEntityId,
      createdAt: new Date(),
    } as BusinessEntityIntegrationDoc;

    const result = await this.integrationsCollection.insertOne(newIntegration);
    return { ...newIntegration, _id: result.insertedId };
  }

  async findIntegrationById(
    integrationId: ObjectId,
  ): Promise<BusinessEntityIntegrationDoc | null> {
    return this.integrationsCollection.findOne({ _id: integrationId });
  }

  async findIntegrationByBusinessEntityAndType(
    integrationBusinessEntityId: ObjectId,
    integrationIntegrationType: any,
  ): Promise<BusinessEntityIntegrationDoc | null> {
    return this.integrationsCollection.findOne({
      businessEntityId: integrationBusinessEntityId,
      integrationType: integrationIntegrationType,
    });
  }

  async findAllIntegrationsByBusinessEntityAndType(
    integrationBusinessEntityId: ObjectId,
    integrationIntegrationType: any,
  ): Promise<BusinessEntityIntegrationDoc[]> {
    return this.integrationsCollection
      .find({
        businessEntityId: integrationBusinessEntityId,
        integrationType: integrationIntegrationType,
      })
      .toArray();
  }

  async findAllIntegrationsByBusinessEntity(
    integrationBusinessEntityId: ObjectId,
  ): Promise<BusinessEntityIntegrationDoc[]> {
    return this.integrationsCollection
      .find({ businessEntityId: integrationBusinessEntityId })
      .toArray();
  }

  async updateIntegration(
    integrationId: ObjectId,
    integrationUpdates: any,
  ): Promise<BusinessEntityIntegrationDoc | null> {
    return this.integrationsCollection.findOneAndUpdate(
      { _id: integrationId },
      {
        $set: {
          ...integrationUpdates,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
  }

  async deleteIntegration(
    integrationId: ObjectId,
  ): Promise<boolean> {
    const result = await this.integrationsCollection.deleteOne({ _id: integrationId });
    return result.deletedCount > 0;
  }

  // ═════════════════════════════════════════════════════════
  //  SOCIAL MEDIA DATA
  // ═════════════════════════════════════════════════════════

  private get socialMediaCollection() {
    return this.db.businessEntitySocialMediaDataCollection;
  }

  async saveRawSocialMediaData(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    platform: SocialMediaPlatform,
    pageUrl: string,
    handle: string | undefined,
    rawData: Record<string, any>,
    parsedData?: Record<string, any>,
  ): Promise<BusinessEntitySocialMediaDataDoc> {
    const doc: BusinessEntitySocialMediaDataDoc = {
      _id: new ObjectId(),
      tenantId,
      businessEntityId,
      platform,
      pageUrl,
      handle,
      rawData,
      parsedData,
      isProcessed: false,
      scrapedAt: new Date(),
      createdAt: new Date(),
    };
    await this.socialMediaCollection.insertOne(doc);
    return doc;
  }

  async findSocialMediaByBusinessEntityAndPlatform(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    platform: SocialMediaPlatform,
  ): Promise<BusinessEntitySocialMediaDataDoc[]> {
    return this.socialMediaCollection
      .find({
        tenantId,
        businessEntityId,
        platform,
        deletedAt: { $exists: false },
      })
      .sort({ scrapedAt: -1 })
      .toArray();
  }

  async findSocialMediaByBusinessEntity(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    limit: number = 50,
  ): Promise<BusinessEntitySocialMediaDataDoc[]> {
    return this.socialMediaCollection
      .find({
        tenantId,
        businessEntityId,
        deletedAt: { $exists: false },
      })
      .sort({ scrapedAt: -1 })
      .limit(limit)
      .toArray();
  }

  async findSocialMediaByUrl(
    tenantId: ObjectId,
    pageUrl: string,
  ): Promise<BusinessEntitySocialMediaDataDoc | null> {
    return this.socialMediaCollection.findOne({
      tenantId,
      pageUrl,
      deletedAt: { $exists: false },
    });
  }

  async markSocialMediaAsProcessed(
    tenantId: ObjectId,
    dataId: ObjectId,
  ): Promise<boolean> {
    const result = await this.socialMediaCollection.updateOne(
      {
        _id: dataId,
        tenantId,
        deletedAt: { $exists: false },
      },
      {
        $set: {
          isProcessed: true,
          updatedAt: new Date(),
        },
      },
    );
    return result.modifiedCount > 0;
  }

  async deleteSocialMediaById(
    tenantId: ObjectId,
    dataId: ObjectId,
  ): Promise<boolean> {
    const result = await this.socialMediaCollection.updateOne(
      {
        _id: dataId,
        tenantId,
        deletedAt: { $exists: false },
      },
      { $set: { deletedAt: new Date() } },
    );
    return result.modifiedCount > 0;
  }

  async getLatestSocialMediaDataForBusinessEntity(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
  ): Promise<Record<SocialMediaPlatform, BusinessEntitySocialMediaDataDoc | null>> {
    const platforms = Object.values(SocialMediaPlatform);
    const result: Record<SocialMediaPlatform, BusinessEntitySocialMediaDataDoc | null> = {} as any;

    for (const platform of platforms) {
      const data = await this.socialMediaCollection
        .find({
          tenantId,
          businessEntityId: new ObjectId(businessEntityId),
          platform,
          deletedAt: { $exists: false },
        })
        .sort({ scrapedAt: -1 })
        .limit(1)
        .toArray();
      result[platform] = data.length > 0 ? data[0] : null;
    }

    return result;
  }

  // ═════════════════════════════════════════════════════════
  //  RAW COLLECTION ACCESS (for complex queries)
  // ═════════════════════════════════════════════════════════

  getReceiptsCollectionRaw() {
    return this.receiptsCollection;
  }
}
