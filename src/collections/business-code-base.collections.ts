import { ObjectId } from 'mongodb';
import type {
  BusinessCodeBaseGenerationState,
  BusinessCodeBaseStagingAreaState,
  BusinessCodeBaseEnvironmentEventAction,
  BusinessCodeBaseFileChangeAction,
  BusinessCodeBaseFileStorageKind,
} from '../schemas/enums.schema.js';
import type { SalesAssistantQuickConfigDoc } from './assistants.collections.js';



// ── File version (the blob registry; only place bytes live) ────────────────
export interface BusinessCodeBaseFileVersionDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  size: number;
  mimeType: string;
  userMetadata?: Record<string, unknown>;
  storage: {
    kind: BusinessCodeBaseFileStorageKind;
    content?: string;
    uri?: string;
  };
  isDeleteMarker: boolean;
  createdAt: Date;
}

// ── Key → version reference (used in generation manifests and staging overlays)
export interface FileVersionEntry {
  key: string;
  versionId: ObjectId;
}

// ── Change summary sub-doc (used in generation deltas and environment comparisons) ──
export interface BusinessCodeBaseGenerationDeltaDoc {
  added: string[];
  modified: string[];
  removed: string[];
}

export interface BusinessCodeBaseValidationResultsDoc {
  passed: boolean;
  errors: string[];
}

// ── Generation (sealed, reference-only manifest) ─────────────────────────────
export interface BusinessCodeBaseGenerationDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  environment: string;
  files: FileVersionEntry[];
  parentGenerationId?: ObjectId;
  diffSummary: BusinessCodeBaseGenerationDeltaDoc;
  validationResults: BusinessCodeBaseValidationResultsDoc;
  state: BusinessCodeBaseGenerationState;
  message: string;
  author: string;
  domainsTouched?: string[];
  sealedAt?: Date;
  createdAt: Date;
  approvedAt?: Date;
  promotedAt?: Date;
  rolledBackAt?: Date;
  rejectedAt?: Date;
  skillVersions?: Record<string, string>;
  skillDependencies?: Record<string, Record<string, string>>;
}

// ── Staging area (mutable overlay, one per edit thread) ──────────────────────
export interface BusinessCodeBaseStagingAreaDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  threadId: string;
  description: string;
  createdBy: ObjectId;
  conversationThreadId?: string;
  baseEnvironment: string;
  baseGenerationId: ObjectId;
  pendingEdits: FileVersionEntry[];
  pendingDeletes: string[];
  state: BusinessCodeBaseStagingAreaState;
  createdAt: Date;
  updatedAt: Date;
  skillVersions?: Record<string, string>;
  skillDependencies?: Record<string, Record<string, string>>;
  dirtySkills?: string[];
}

// ── Environment event log (audit) ────────────────────────────────────────────
export interface BusinessCodeBaseEnvironmentEventDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  environment: string;
  action: BusinessCodeBaseEnvironmentEventAction;
  fromGenerationId: ObjectId;
  toGenerationId: ObjectId;
  sourceEnvironmentHeadAtAction: ObjectId;
  reason?: string;
  performedBy: string;
  performedAt: Date;
}

// ── HEAD pointers (embedded on BusinessEntityDoc) ────────────────────────────
export interface BusinessCodeBaseEnvironmentHeadDoc {
  currentGenerationId: ObjectId;
  salesAssistantQuickConfig?: SalesAssistantQuickConfigDoc;
  lockThreadId?: string;
  lockAcquiredAt?: Date;
}

export interface BusinessCodeBaseHeadDoc {
  environments: Record<string, BusinessCodeBaseEnvironmentHeadDoc>;
}
