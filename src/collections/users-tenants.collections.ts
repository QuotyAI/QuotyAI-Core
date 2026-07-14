import { ObjectId } from 'mongodb';
import { Country } from '../handbooks/countries.handbook';

export interface TenantDoc {
  _id: ObjectId;

  name: string;

  description?: string;

  countryCode?: Country;

  preferredTimezone?: string;

  teamLanguageCode?: string;

  encryptedDek?: string; // Per-tenant Data Encryption Key, wrapped with the global KEK

  createdBy: ObjectId;

  createdAt: Date;

  updatedAt?: Date;

  deletedAt?: Date;
}

export interface UserDoc {
  _id: ObjectId;

  firebaseId: string; // Reference to Firebase user ID

  email: string;

  role?: string;

  selectedTenantId: ObjectId; // Currently selected tenant ID

  isActive: boolean;

  createdAt: Date;

  updatedAt?: Date;

  deletedAt?: Date;
}

export interface UserTenantDoc {
  _id: ObjectId;

  userId: ObjectId;

  tenantId: ObjectId;

  role: 'admin' | 'member'; // Role within the tenant

  assignedAt: Date;

  deletedAt?: Date;
}

