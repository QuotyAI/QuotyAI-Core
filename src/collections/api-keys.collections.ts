import { ObjectId } from 'mongodb';

export interface ApiKeyDoc {
  _id: ObjectId;

  name: string;

  key: string; // Hashed API key

  tenantId: ObjectId;

  isActive: boolean;

  createdAt: Date;

  lastUsedAt?: Date;

  expiresAt?: Date;

  deletedAt?: Date;
}
