import { ObjectId } from 'mongodb';
import type { BusinessCodeBaseFileVersionDoc } from '../../collections/business-code-base.collections.js';

export interface PutBytes {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  content: string;
  mimeType: string;
  isDeleteMarker: boolean;
  userMetadata?: Record<string, unknown>;
}

export interface FileStoreBackend {
  put(input: PutBytes): Promise<Pick<BusinessCodeBaseFileVersionDoc, '_id' | 'size' | 'mimeType' | 'storage' | 'isDeleteMarker'>>;
  get(version: Pick<BusinessCodeBaseFileVersionDoc, 'storage' | 'isDeleteMarker'>): Promise<string | undefined>;
}
