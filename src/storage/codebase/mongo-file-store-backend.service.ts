import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { getLogger } from '@logtape/logtape';
import { QuotyAIMongoDb } from '../../config/database.config.js';
import type { BusinessCodeBaseFileVersionDoc } from '../../collections/business-code-base.collections.js';
import { BusinessCodeBaseFileStorageKind } from '../../schemas/enums.schema.js';
import type { FileStoreBackend, PutBytes } from './file-store-backend.interface.js';

const logger = getLogger(['storage', 'codebase', 'mongo-file-store-backend']);

@injectable()
export class MongoFileStoreBackend implements FileStoreBackend {
  constructor(private readonly db: QuotyAIMongoDb) {}

  private get collection() {
    return this.db.businessCodeBaseFileVersionsCollection;
  }

  async put(input: PutBytes): Promise<Pick<BusinessCodeBaseFileVersionDoc, '_id' | 'size' | 'mimeType' | 'storage' | 'isDeleteMarker'>> {
    const size = Buffer.byteLength(input.content, 'utf-8');

    const doc: BusinessCodeBaseFileVersionDoc = {
      _id: new ObjectId(),
      tenantId: input.tenantId,
      businessEntityId: input.businessEntityId,
      size,
      mimeType: input.mimeType,
      userMetadata: input.userMetadata,
      storage: {
        kind: BusinessCodeBaseFileStorageKind.INLINE,
        content: input.isDeleteMarker ? undefined : input.content,
      },
      isDeleteMarker: input.isDeleteMarker,
      createdAt: new Date(),
    };

    await this.collection.insertOne(doc);
    logger.debug('Stored file version id={id} size={size}', { id: doc._id.toHexString(), size });

    return {
      _id: doc._id,
      size: doc.size,
      mimeType: doc.mimeType,
      storage: doc.storage,
      isDeleteMarker: doc.isDeleteMarker,
    };
  }

  async get(version: Pick<BusinessCodeBaseFileVersionDoc, 'storage' | 'isDeleteMarker'>): Promise<string | undefined> {
    if (version.isDeleteMarker) {
      return undefined;
    }

    if (version.storage.kind === BusinessCodeBaseFileStorageKind.INLINE) {
      return version.storage.content ?? undefined;
    }

    // Future: S3/GCS fetch via version.storage.uri
    logger.warn('Non-inline storage kind not yet implemented: kind={kind}', { kind: version.storage.kind });
    return undefined;
  }
}
