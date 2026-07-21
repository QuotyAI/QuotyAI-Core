import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { getLogger } from '@logtape/logtape';
import { QuotyAIMongoDb } from '../../config/database.config.js';
import type {
  BusinessCodeBaseGenerationDoc,
  BusinessCodeBaseStagingAreaDoc,
  BusinessCodeBaseEnvironmentEventDoc,
  BusinessCodeBaseGenerationDeltaDoc,
  BusinessCodeBaseHeadDoc,
  BusinessCodeBaseEnvironmentHeadDoc,
  FileVersionEntry,
} from '../../collections/business-code-base.collections.js';
import type { SalesAssistantQuickConfigDoc } from '../../collections/assistants.collections.js';
import {
  BusinessCodeBaseGenerationState,
  BusinessCodeBaseStagingAreaState,
  BusinessCodeBaseEnvironmentEventAction,
  BusinessCodeBaseEnvironmentName,
  BusinessCodeBaseFileChangeAction,
  AssistantTone,
  PitchIntensity,
  HandoverSensitivity,
} from '../../schemas/enums.schema.js';
import type {
  BusinessCodeBaseGeneration,
  BusinessCodeBaseEnvironmentComparisonResponse,
  BusinessCodeBaseEnvironmentEvent,
} from '../../schemas/business-code-base/generations.schema.js';
import type { BusinessCodeBaseFileVersionDiffResponse } from '../../schemas/business-code-base/files.schema.js';
import type { BusinessCodeBaseFile } from '../../schemas/business-code-base/files.schema.js';
import { MongoFileStoreBackend } from './mongo-file-store-backend.service.js';

const logger = getLogger(['storage', 'codebase', 'business-code-base-storage']);
const STALE_LOCK_TIMEOUT_MS = 30 * 60 * 1000;

const DEFAULT_SALES_ASSISTANT_QUICK_CONFIG: SalesAssistantQuickConfigDoc = {
  canQuote: true,
  checkExternalAvailability: true,
  impersonateHumanAssistant: false,
  makeReservations: true,
  provideIntroduction: true,
  tone: AssistantTone.PROFESSIONAL,
  pitchIntensity: PitchIntensity.NORMAL,
  handoverSensitivity: HandoverSensitivity.DEFAULT,
};

// ── Simple line diff (LCS-based) ───────────────────────────────────────────

interface DiffHunk {
  baseLine: number;
  added: string[];
  removed: string[];
}

function computeLineDiff(linesA: string[], linesB: string[]): DiffHunk[] {
  const m = linesA.length;
  const n = linesB.length;

  // Build LCS table
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (linesA[i - 1] === linesB[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  // Backtrack to produce hunks
  const hunks: DiffHunk[] = [];
  let i = m;
  let j = n;
  const rawHunks: Array<{ baseLine: number; added: string[]; removed: string[] }> = [];

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && linesA[i - 1] === linesB[j - 1]) {
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      // Added line
      rawHunks.push({ baseLine: i, added: [linesB[j - 1]], removed: [] });
      j--;
    } else {
      // Removed line
      rawHunks.push({ baseLine: i - 1, added: [], removed: [linesA[i - 1]] });
      i--;
    }
  }

  rawHunks.reverse();

  // Merge adjacent hunks
  let current: DiffHunk | null = null;
  for (const h of rawHunks) {
    if (!current || h.baseLine > current.baseLine + current.removed.length + 1) {
      if (current) hunks.push(current);
      current = { baseLine: h.baseLine, added: [...h.added], removed: [...h.removed] };
    } else {
      current.removed.push(...h.removed);
      current.added.push(...h.added);
    }
  }
  if (current) hunks.push(current);

  return hunks;
}

type EnvFieldName = keyof BusinessCodeBaseEnvironmentHeadDoc;

function envPath<K extends EnvFieldName>(
  env: string,
  field: K,
): string {
  return `codeBase.environments.${env}.${field}` as const;
}

function findEntry(files: FileVersionEntry[], key: string): FileVersionEntry | undefined {
  return files.find((e) => e.key === key);
}

function upsertEntry(files: FileVersionEntry[], key: string, versionId: ObjectId): FileVersionEntry[] {
  const idx = files.findIndex((e) => e.key === key);
  const entry: FileVersionEntry = { key, versionId };
  if (idx >= 0) {
    const copy = [...files];
    copy[idx] = entry;
    return copy;
  }
  return [...files, entry];
}

function removeEntry(files: FileVersionEntry[], key: string): FileVersionEntry[] {
  return files.filter((e) => e.key !== key);
}

@injectable()
export class BusinessCodeBaseStorageService {
  constructor(
    private readonly db: QuotyAIMongoDb,
    private readonly fileBackend: MongoFileStoreBackend,
  ) {}

  // ── Collection accessors ──────────────────────────────────────────────────

  private get fileVersions() {
    return this.db.businessCodeBaseFileVersionsCollection;
  }

  private get generations() {
    return this.db.businessCodeBaseGenerationsCollection;
  }

  private get stagingAreas() {
    return this.db.businessCodeBaseStagingAreasCollection;
  }

  private get events() {
    return this.db.businessCodeBaseEnvironmentEventsCollection;
  }

  private get businesses() {
    return this.db.businessEntitiesCollection;
  }

  // ── File / version registry ─────────────────────────────────────────────

  async resolveKeyFromGeneration(
    environment: BusinessCodeBaseEnvironmentName,
    currentGenerationId: ObjectId,
    key: string,
  ): Promise<string | undefined> {
    const gen = await this.generations.findOne({ _id: currentGenerationId });
    if (!gen) return undefined;

    const entry = findEntry(gen.files, key);
    if (!entry) return undefined;

    const versionDoc = await this.fileVersions.findOne({ _id: entry.versionId });
    if (!versionDoc) return undefined;

    return this.fileBackend.get(versionDoc);
  }

  async listKeysUnderPrefix(
    environment: BusinessCodeBaseEnvironmentName,
    currentGenerationId: ObjectId,
    prefix: string,
  ): Promise<BusinessCodeBaseFile[]> {
    const gen = await this.generations.findOne({ _id: currentGenerationId });
    if (!gen) return [];

    const entries = gen.files.filter((e) => e.key.startsWith(prefix));
    const results: BusinessCodeBaseFile[] = [];

    for (const entry of entries) {
      const versionDoc = await this.fileVersions.findOne({ _id: entry.versionId });
      if (!versionDoc) continue;

      const content = await this.fileBackend.get(versionDoc);
      if (content === undefined) continue;

      results.push({
        _id: versionDoc._id,
        key: entry.key,
        size: versionDoc.size,
        mimeType: versionDoc.mimeType,
        content,
        createdAt: versionDoc.createdAt,
      });
    }

    return results;
  }

  async listFileVersionsForKey(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    environment: BusinessCodeBaseEnvironmentName,
    fileKey: string,
  ): Promise<Array<{
    generationId: ObjectId;
    versionId: ObjectId;
    createdAt: Date;
    message: string;
    author: string;
    state: BusinessCodeBaseGenerationState;
  }>> {
    const docs = await this.generations
      .find({ tenantId, businessEntityId, environment })
      .sort({ createdAt: -1 })
      .toArray();

    const results: Array<{
      generationId: ObjectId;
      versionId: ObjectId;
      createdAt: Date;
      message: string;
      author: string;
      state: BusinessCodeBaseGenerationState;
    }> = [];

    for (const doc of docs) {
      const isInDelta =
        doc.diffSummary.added.includes(fileKey) ||
        doc.diffSummary.modified.includes(fileKey) ||
        doc.diffSummary.removed.includes(fileKey);

      if (!isInDelta) continue;

      const entry = doc.files.find((f) => f.key === fileKey);
      if (!entry) continue;

      results.push({
        generationId: doc._id,
        versionId: entry.versionId,
        createdAt: doc.createdAt,
        message: doc.message,
        author: doc.author,
        state: doc.state,
      });
    }

    return results;
  }

  async getFileVersionContent(
    tenantId: ObjectId,
    versionId: ObjectId,
  ): Promise<{ content: string; mimeType: string; size: number } | null> {
    const versionDoc = await this.fileVersions.findOne({ _id: versionId, tenantId });
    if (!versionDoc) return null;

    const content = await this.fileBackend.get(versionDoc);
    if (content === undefined) return null;

    return {
      content,
      mimeType: versionDoc.mimeType,
      size: versionDoc.size,
    };
  }

  async putVersionToStaging(
    stagingAreaId: ObjectId,
    key: string,
    content: string,
    mimeType: string,
    opts?: { userMetadata?: Record<string, unknown> },
  ): Promise<void> {
    const stagingArea = await this.stagingAreas.findOne({ _id: stagingAreaId });
    if (!stagingArea) throw new Error('Staging area not found');

    const version = await this.fileBackend.put({
      tenantId: stagingArea.tenantId,
      businessEntityId: stagingArea.businessEntityId,
      content,
      mimeType,
      isDeleteMarker: false,
      userMetadata: opts?.userMetadata,
    });

    const edits = upsertEntry(stagingArea.pendingEdits, key, version._id);
    const deletes = stagingArea.pendingDeletes.filter((k) => k !== key);

    await this.stagingAreas.updateOne(
      { _id: stagingAreaId },
      { $set: { pendingEdits: edits, pendingDeletes: deletes, updatedAt: new Date() } },
    );
  }

  async deleteKeyFromStaging(stagingAreaId: ObjectId, key: string): Promise<void> {
    const stagingArea = await this.stagingAreas.findOne({ _id: stagingAreaId });
    if (!stagingArea) throw new Error('Staging area not found');

    const edits = removeEntry(stagingArea.pendingEdits, key);
    const deletes = [...new Set([...stagingArea.pendingDeletes, key])];

    await this.stagingAreas.updateOne(
      { _id: stagingAreaId },
      { $set: { pendingEdits: edits, pendingDeletes: deletes, updatedAt: new Date() } },
    );
  }

  async readFromStaging(stagingAreaId: ObjectId, key: string): Promise<string | undefined> {
    const stagingArea = await this.stagingAreas.findOne({ _id: stagingAreaId });
    if (!stagingArea) return undefined;

    if (stagingArea.pendingDeletes.includes(key)) return undefined;

    const editEntry = findEntry(stagingArea.pendingEdits, key);
    if (editEntry) {
      const versionDoc = await this.fileVersions.findOne({ _id: editEntry.versionId });
      if (versionDoc) return this.fileBackend.get(versionDoc);
    }

    return this.resolveKeyFromGeneration(
      stagingArea.baseEnvironment,
      stagingArea.baseGenerationId,
      key,
    );
  }

  /**
   * Writes a file directly to an environment: creates a new version, forks the
   * current generation with the updated files, and atomically swaps the
   * environment pointer (CAS). Throws on CAS contention — caller should retry.
   */
  async writeFile(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    environment: BusinessCodeBaseEnvironmentName,
    key: string,
    content: string,
    mimeType: string,
    author?: string,
    message?: string,
  ): Promise<void> {
    const head = await this.getCodeBaseHead(tenantId, businessEntityId);
    if (!head) throw new Error('Code base head not initialized');

    const envHead = head.environments[environment];
    if (!envHead) throw new Error(`Environment '${environment}' not found`);

    const currentGenId = envHead.currentGenerationId;

    const currentGen = await this.generations.findOne({ _id: currentGenId });
    if (!currentGen) throw new Error(`Generation not found: ${currentGenId}`);

    const version = await this.fileBackend.put({
      tenantId,
      businessEntityId,
      content,
      mimeType,
      isDeleteMarker: false,
    });

    const newFiles = upsertEntry(currentGen.files, key, version._id);

    const added = !findEntry(currentGen.files, key) ? [key] : [];
    const existing = findEntry(currentGen.files, key);
    const modified = existing && !existing.versionId.equals(version._id) ? [key] : [];

    const now = new Date();
    const genDoc: BusinessCodeBaseGenerationDoc = {
      _id: new ObjectId(),
      tenantId,
      businessEntityId,
      environment,
      files: newFiles,
      parentGenerationId: currentGenId,
      diffSummary: { added, modified, removed: [] },
      validationResults: { passed: true, errors: [] },
      state: BusinessCodeBaseGenerationState.APPROVED,
      message: message ?? `Edit: ${key}`,
      author: author ?? 'agent',
      approvedAt: now,
      createdAt: now,
    };

    await this.generations.insertOne(genDoc);

    const swapped = await this.swapGenerationPointer(tenantId, businessEntityId, environment, currentGenId, genDoc._id);
    if (!swapped) {
      await this.generations.deleteOne({ _id: genDoc._id });
      throw new Error(`Concurrent write detected on environment '${environment}', retry`);
    }
  }

  async deleteFile(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    environment: BusinessCodeBaseEnvironmentName,
    key: string,
    author?: string,
    message?: string,
  ): Promise<void> {
    const head = await this.getCodeBaseHead(tenantId, businessEntityId);
    if (!head) throw new Error('Code base head not initialized');

    const envHead = head.environments[environment];
    if (!envHead) throw new Error(`Environment '${environment}' not found`);

    const currentGenId = envHead.currentGenerationId;

    const currentGen = await this.generations.findOne({ _id: currentGenId });
    if (!currentGen) throw new Error(`Generation not found: ${currentGenId}`);

    if (!findEntry(currentGen.files, key)) {
      throw new Error(`Object not found: ${key}`);
    }

    const newFiles = removeEntry(currentGen.files, key);

    const now = new Date();
    const genDoc: BusinessCodeBaseGenerationDoc = {
      _id: new ObjectId(),
      tenantId,
      businessEntityId,
      environment,
      files: newFiles,
      parentGenerationId: currentGenId,
      diffSummary: { added: [], modified: [], removed: [key] },
      validationResults: { passed: true, errors: [] },
      state: BusinessCodeBaseGenerationState.APPROVED,
      message: message ?? `Delete: ${key}`,
      author: author ?? 'agent',
      approvedAt: now,
      createdAt: now,
    };

    await this.generations.insertOne(genDoc );

    const swapped = await this.swapGenerationPointer(tenantId, businessEntityId, environment, currentGenId, genDoc._id);
    if (!swapped) {
      await this.generations.deleteOne({ _id: genDoc._id });
      throw new Error(`Concurrent write detected on environment '${environment}', retry`);
    }
  }

  async cleanEnvironment(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    environment: BusinessCodeBaseEnvironmentName,
    author?: string,
    message?: string,
  ): Promise<{ success: boolean; removedCount: number }> {
    const head = await this.getCodeBaseHead(tenantId, businessEntityId);
    if (!head) throw new Error('Code base head not initialized');

    const envHead = head.environments[environment];
    if (!envHead) throw new Error(`Environment '${environment}' not found`);

    const currentGenId = envHead.currentGenerationId;
    const currentGen = await this.generations.findOne({ _id: currentGenId });
    if (!currentGen) throw new Error(`Generation not found: ${currentGenId}`);

    const removedCount = currentGen.files.length;
    if (removedCount === 0) return { success: true, removedCount: 0 };

    const now = new Date();
    const genDoc: BusinessCodeBaseGenerationDoc = {
      _id: new ObjectId(),
      tenantId,
      businessEntityId,
      environment,
      files: [],
      parentGenerationId: currentGenId,
      diffSummary: { added: [], modified: [], removed: currentGen.files.map((e) => e.key) },
      validationResults: { passed: true, errors: [] },
      state: BusinessCodeBaseGenerationState.APPROVED,
      message: message ?? `Clean: ${environment}`,
      author: author ?? 'agent',
      approvedAt: now,
      createdAt: now,
    };

    await this.generations.insertOne(genDoc );

    const swapped = await this.swapGenerationPointer(tenantId, businessEntityId, environment, currentGenId, genDoc._id);
    if (!swapped) {
      await this.generations.deleteOne({ _id: genDoc._id });
      throw new Error(`Concurrent write detected on environment '${environment}', retry`);
    }

    await this.recordEvent(
      tenantId, businessEntityId, environment,
      BusinessCodeBaseEnvironmentEventAction.CLEAN,
      currentGenId, genDoc._id, genDoc._id,
      author ?? 'agent',
      message ?? `Clean: ${environment}`,
    );

    return { success: true, removedCount };
  }

  // ── Generations ───────────────────────────────────────────────────────────

  async getGeneration(genId: ObjectId): Promise<BusinessCodeBaseGeneration | undefined> {
    const doc = await this.generations.findOne({ _id: genId });
    if (!doc) return undefined;
    return this.toGeneration(doc);
  }

  async listGenerations(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    environment: BusinessCodeBaseEnvironmentName,
    limit = 50,
  ): Promise<BusinessCodeBaseGeneration[]> {
    const docs = await this.generations
      .find({ tenantId, businessEntityId, environment })
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();
    return docs.map((d) => this.toGeneration(d));
  }

  async sealStagingAreaIntoGeneration(
    stagingAreaId: ObjectId,
    message: string,
    author: string,
    validation: { passed: boolean; errors: string[] },
  ): Promise<BusinessCodeBaseGeneration> {
    const stagingArea = await this.stagingAreas.findOne({ _id: stagingAreaId });
    if (!stagingArea) throw new Error('Staging area not found');

    let baseGen = await this.generations.findOne({ _id: stagingArea.baseGenerationId });
    if (!baseGen) {
      logger.warn('Base generation not found, creating empty base genId={genId}', { genId: stagingArea.baseGenerationId.toHexString() });
      const emptyGen: BusinessCodeBaseGenerationDoc = {
        _id: stagingArea.baseGenerationId,
        tenantId: stagingArea.tenantId,
        businessEntityId: stagingArea.businessEntityId,
        environment: stagingArea.baseEnvironment,
        files: [],
        diffSummary: { added: [], modified: [], removed: [] },
        validationResults: { passed: true, errors: [] },
        state: BusinessCodeBaseGenerationState.DRAFT,
        message: 'Reconstructed base',
        author: 'system',
        createdAt: new Date(),
      };
      await this.generations.insertOne(emptyGen );
      baseGen = emptyGen;
    }

    // Start from base files, apply overlay adds/updates
    let mergedFiles = [...baseGen.files];
    for (const entry of stagingArea.pendingEdits) {
      mergedFiles = upsertEntry(mergedFiles, entry.key, entry.versionId);
    }
    // Remove deleted keys
    for (const key of stagingArea.pendingDeletes) {
      mergedFiles = removeEntry(mergedFiles, key);
    }

    const added: string[] = [];
    const modified: string[] = [];
    const removed: string[] = [];

    for (const entry of mergedFiles) {
      const baseEntry = findEntry(baseGen.files, entry.key);
      if (!baseEntry) {
        added.push(entry.key);
      } else if (!baseEntry.versionId.equals(entry.versionId)) {
        modified.push(entry.key);
      }
    }
    for (const baseEntry of baseGen.files) {
      if (!findEntry(mergedFiles, baseEntry.key)) {
        removed.push(baseEntry.key);
      }
    }

    const diffSummary: BusinessCodeBaseGenerationDeltaDoc = { added, modified, removed };
    const domainsTouched = [...new Set([...added, ...modified, ...removed].map((k) => k.split('/')[1]).filter(Boolean))];

    const now = new Date();
    const genDoc: BusinessCodeBaseGenerationDoc = {
      _id: new ObjectId(),
      tenantId: stagingArea.tenantId,
      businessEntityId: stagingArea.businessEntityId,
      environment: stagingArea.baseEnvironment,
      files: mergedFiles,
      parentGenerationId: stagingArea.baseGenerationId,
      diffSummary,
      validationResults: validation,
      state: BusinessCodeBaseGenerationState.PROPOSED,
      message,
      author,
      domainsTouched,
      sealedAt: now,
      createdAt: now,
      skillVersions: stagingArea.skillVersions,
      skillDependencies: stagingArea.skillDependencies,
    };

    await this.generations.insertOne(genDoc );
    await this.stagingAreas.updateOne(
      { _id: stagingAreaId },
      { $set: { state: BusinessCodeBaseStagingAreaState.SEALED, updatedAt: now } },
    );

    logger.info('Sealed staging into genId={genId} files={count} added={added} modified={modified} removed={removed}', {
      genId: genDoc._id.toHexString(),
      count: mergedFiles.length,
      added: added.length,
      modified: modified.length,
      removed: removed.length,
    });
    return this.toGeneration(genDoc);
  }

  async updateGenerationState(
    genId: ObjectId,
    state: BusinessCodeBaseGenerationState,
    extra?: Partial<{ approvedAt: Date; promotedAt: Date; rolledBackAt: Date; rejectedAt: Date }>,
  ): Promise<void> {
    const update: Record<string, unknown> = { $set: { state } };
    if (extra) {
      for (const [key, value] of Object.entries(extra)) {
        if (value !== undefined) {
          (update.$set as Record<string, unknown>)[key] = value;
        }
      }
    }
    await this.generations.updateOne({ _id: genId }, update);
  }

  // ── Staging areas ─────────────────────────────────────────────────────────

  async openStagingArea(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    threadId: string,
    description: string,
    createdBy: ObjectId,
    baseEnvironment: BusinessCodeBaseEnvironmentName,
    baseGenerationId: ObjectId,
    conversationThreadId?: string,
  ): Promise<ObjectId> {
    const now = new Date();
    const doc: BusinessCodeBaseStagingAreaDoc = {
      _id: new ObjectId(),
      tenantId,
      businessEntityId,
      threadId,
      description,
      createdBy,
      conversationThreadId,
      baseEnvironment,
      baseGenerationId,
      pendingEdits: [],
      pendingDeletes: [],
      state: BusinessCodeBaseStagingAreaState.OPEN,
      createdAt: now,
      updatedAt: now,
    };

    await this.stagingAreas.insertOne(doc );
    return doc._id;
  }

  async getStagingAreaByThread(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    threadId: string,
  ): Promise<BusinessCodeBaseStagingAreaDoc | undefined> {
    const doc = await this.stagingAreas.findOne({
      tenantId,
      businessEntityId,
      threadId,
      state: BusinessCodeBaseStagingAreaState.OPEN,
    });
    return doc ?? undefined;
  }

  async abandonStagingArea(stagingAreaId: ObjectId): Promise<void> {
    await this.stagingAreas.updateOne(
      { _id: stagingAreaId },
      { $set: { state: BusinessCodeBaseStagingAreaState.ABANDONED, updatedAt: new Date() } },
    );
  }

  async listKeysUnderStagingArea(
    stagingAreaId: ObjectId,
  ): Promise<Array<{ key: string; content: string }>> {
    const stagingArea = await this.stagingAreas.findOne({ _id: stagingAreaId });
    if (!stagingArea) return [];

    const result: Array<{ key: string; content: string }> = [];

    // First, load base generation keys
    const baseFiles = await this.listKeysUnderPrefix(
      stagingArea.baseEnvironment,
      stagingArea.baseGenerationId,
      '/',
    );
    const baseMap = new Map(baseFiles.map((o) => [o.key, o.content]));

    // Apply pending edits
    for (const entry of stagingArea.pendingEdits) {
      const versionDoc = await this.fileVersions.findOne({ _id: entry.versionId });
      if (versionDoc?.storage?.content) {
        baseMap.set(entry.key, versionDoc.storage.content);
      }
    }

    // Remove deleted keys
    for (const key of stagingArea.pendingDeletes) {
      baseMap.delete(key);
    }

    for (const [key, content] of baseMap) {
      result.push({ key, content });
    }

    return result;
  }

  // ── HEAD pointer + advisory lock ──────────────────────────────────────────

  async getCodeBaseHead(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
  ): Promise<BusinessCodeBaseHeadDoc | undefined> {
    const doc = await this.businesses.findOne({ _id: businessEntityId, tenantId });
    return doc?.codeBase ?? undefined;
  }

  async ensureSeeded(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
  ): Promise<BusinessCodeBaseHeadDoc> {
    const existing = await this.getCodeBaseHead(tenantId, businessEntityId);
    if (existing) {
      // Verify that the referenced generations actually exist
      const nextGen = await this.generations.findOne({ _id: existing.environments[BusinessCodeBaseEnvironmentName.NEXT].currentGenerationId });
      const liveGen = await this.generations.findOne({ _id: existing.environments[BusinessCodeBaseEnvironmentName.LIVE].currentGenerationId });
      if (nextGen && liveGen) return existing;
      logger.warn('ensureSeeded: head exists but generations missing, re-seeding beId={beId}', { beId: businessEntityId.toHexString() });
    }

    const now = new Date();

    const nextGen: BusinessCodeBaseGenerationDoc = {
      _id: new ObjectId(),
      tenantId,
      businessEntityId,
      environment: BusinessCodeBaseEnvironmentName.NEXT,
      files: [],
      diffSummary: { added: [], modified: [], removed: [] },
      validationResults: { passed: true, errors: [] },
      state: BusinessCodeBaseGenerationState.DRAFT,
      message: 'Initial seed',
      author: 'system',
      createdAt: now,
    };

    const liveGen: BusinessCodeBaseGenerationDoc = {
      _id: new ObjectId(),
      tenantId,
      businessEntityId,
      environment: BusinessCodeBaseEnvironmentName.LIVE,
      files: [],
      diffSummary: { added: [], modified: [], removed: [] },
      validationResults: { passed: true, errors: [] },
      state: BusinessCodeBaseGenerationState.DRAFT,
      message: 'Initial seed',
      author: 'system',
      createdAt: now,
    };

    await this.generations.insertMany([nextGen, liveGen]);

    const head: BusinessCodeBaseHeadDoc = {
      environments: {
        next: { currentGenerationId: nextGen._id, salesAssistantQuickConfig: DEFAULT_SALES_ASSISTANT_QUICK_CONFIG },
        live: { currentGenerationId: liveGen._id, salesAssistantQuickConfig: DEFAULT_SALES_ASSISTANT_QUICK_CONFIG },
      },
    };

    await this.businesses.updateOne(
      { _id: businessEntityId, tenantId },
      { $set: { codeBase: head, updatedAt: now } },
    );

    logger.info('Seeded code base head for businessEntity={beId}', { beId: businessEntityId.toHexString() });
    return head;
  }

  async acquireLock(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    threadId: string,
    environment: BusinessCodeBaseEnvironmentName,
  ): Promise<boolean> {
    const now = new Date();
    const staleThreshold = new Date(now.getTime() - STALE_LOCK_TIMEOUT_MS);

    const result = await this.businesses.updateOne(
      {
        _id: businessEntityId,
        tenantId,
        $or: [
          { [envPath(environment, 'lockThreadId')]: { $exists: false } },
          { [envPath(environment, 'lockAcquiredAt')]: { $lt: staleThreshold } },
        ],
      },
      {
        $set: {
          [envPath(environment, 'lockThreadId')]: threadId,
          [envPath(environment, 'lockAcquiredAt')]: now,
          updatedAt: now,
        },
      },
    );

    return result.modifiedCount > 0;
  }

  async releaseLock(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    environment: BusinessCodeBaseEnvironmentName,
  ): Promise<void> {
    await this.businesses.updateOne(
      { _id: businessEntityId, tenantId },
      {
        $unset: {
          [envPath(environment, 'lockThreadId')]: '',
          [envPath(environment, 'lockAcquiredAt')]: '',
        },
        $set: { updatedAt: new Date() },
      },
    );
  }

  async swapGenerationPointer(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    environment: BusinessCodeBaseEnvironmentName,
    fromGenId: ObjectId,
    toGenId: ObjectId,
  ): Promise<boolean> {
    const now = new Date();
    const result = await this.businesses.updateOne(
      {
        _id: businessEntityId,
        tenantId,
        [envPath(environment, 'currentGenerationId')]: fromGenId,
      },
      {
        $set: {
          [envPath(environment, 'currentGenerationId')]: toGenId,
          updatedAt: now,
        },
        $unset: {
          [envPath(environment, 'lockThreadId')]: '',
          [envPath(environment, 'lockAcquiredAt')]: '',
        },
      },
    );

    if (result.modifiedCount === 0) {
      logger.warn('CAS contention on swapGenerationPointer env={env}', { env: environment });
    }

    return result.modifiedCount > 0;
  }

  // ── Environment event log ─────────────────────────────────────────────────

  async recordEvent(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    environment: BusinessCodeBaseEnvironmentName,
    action: BusinessCodeBaseEnvironmentEventAction,
    fromGenerationId: ObjectId,
    toGenerationId: ObjectId,
    sourceEnvironmentHeadAtAction: ObjectId,
    performedBy: string,
    reason?: string,
  ): Promise<void> {
    const doc: BusinessCodeBaseEnvironmentEventDoc = {
      _id: new ObjectId(),
      tenantId,
      businessEntityId,
      environment,
      action,
      fromGenerationId,
      toGenerationId,
      sourceEnvironmentHeadAtAction,
      reason,
      performedBy,
      performedAt: new Date(),
    };

    await this.events.insertOne(doc );
  }

  async listEvents(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    environment: BusinessCodeBaseEnvironmentName,
    limit = 50,
  ): Promise<BusinessCodeBaseEnvironmentEvent[]> {
    const docs = await this.events
      .find({ tenantId, businessEntityId, environment })
      .sort({ performedAt: -1 })
      .limit(limit)
      .toArray();
    return docs.map((d) => ({
      _id: d._id,
      environment: d.environment,
      action: d.action,
      fromGenerationId: d.fromGenerationId,
      toGenerationId: d.toGenerationId,
      reason: d.reason,
      performedBy: d.performedBy,
      performedAt: d.performedAt,
    }));
  }

  // ── Promotion & Rollback ───────────────────────────────────────────────────

  async promote(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    operatorId: string,
    reason?: string,
  ): Promise<{ success: boolean; message: string }> {
    try {
      const head = await this.getCodeBaseHead(tenantId, businessEntityId);
      if (!head) return { success: false, message: 'Code base head not initialized' };
      const nextGenId = head.environments[BusinessCodeBaseEnvironmentName.NEXT].currentGenerationId;
      const liveGenId = head.environments[BusinessCodeBaseEnvironmentName.LIVE].currentGenerationId;
      if (nextGenId.equals(liveGenId)) return { success: false, message: 'Nothing to promote' };
      const nextGen = await this.getGeneration(nextGenId);
      if (!nextGen) return { success: false, message: 'Next generation not found' };
      if (nextGen.state !== BusinessCodeBaseGenerationState.APPROVED) return { success: false, message: `Next generation is '${nextGen.state}'` };
      const swapped = await this.swapGenerationPointer(tenantId, businessEntityId, BusinessCodeBaseEnvironmentName.LIVE, liveGenId, nextGenId);
      if (!swapped) return { success: false, message: 'CAS contention on live pointer' };
      await this.updateGenerationState(nextGenId, BusinessCodeBaseGenerationState.PROMOTED, { promotedAt: new Date() });
      await this.recordEvent(tenantId, businessEntityId, BusinessCodeBaseEnvironmentName.LIVE, BusinessCodeBaseEnvironmentEventAction.PROMOTE, liveGenId, nextGenId, nextGenId, operatorId, reason);
      return { success: true, message: `Live updated to generation ${nextGenId}.` };
    } catch (err) {
      const message = `Promotion failed: ${err instanceof Error ? err.message : String(err)}`;
      logger.error(message);
      return { success: false, message };
    }
  }

  async rollback(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    targetGenerationId: ObjectId,
    operatorId: string,
    reason?: string,
  ): Promise<{ success: boolean; message: string }> {
    try {
      const head = await this.getCodeBaseHead(tenantId, businessEntityId);
      if (!head) return { success: false, message: 'Code base head not initialized' };
      const currentId = head.environments[BusinessCodeBaseEnvironmentName.LIVE].currentGenerationId;
      if (targetGenerationId.equals(currentId)) return { success: false, message: 'Target is already live HEAD' };
      const swapped = await this.swapGenerationPointer(tenantId, businessEntityId, BusinessCodeBaseEnvironmentName.LIVE, currentId, targetGenerationId);
      if (!swapped) return { success: false, message: 'CAS contention on live pointer' };
      await this.updateGenerationState(targetGenerationId, BusinessCodeBaseGenerationState.ROLLED_BACK, { rolledBackAt: new Date() });
      await this.recordEvent(tenantId, businessEntityId, BusinessCodeBaseEnvironmentName.LIVE, BusinessCodeBaseEnvironmentEventAction.ROLLBACK, currentId, targetGenerationId, targetGenerationId, operatorId, reason);
      return { success: true, message: `Live rolled back to generation ${targetGenerationId}.` };
    } catch (err) {
      const message = `Rollback failed: ${err instanceof Error ? err.message : String(err)}`;
      logger.error(message);
      return { success: false, message };
    }
  }

  // ── Environment Comparison ──────────────────────────────────────────────────

  async compareEnvironmentHeads(
    genIdA: ObjectId,
    genIdB: ObjectId,
  ): Promise<BusinessCodeBaseEnvironmentComparisonResponse> {
    const genA = await this.generations.findOne({ _id: genIdA });
    const genB = await this.generations.findOne({ _id: genIdB });

    const filesA = genA?.files ?? [];
    const filesB = genB?.files ?? [];
    const keysA = new Set(filesA.map((e) => e.key));
    const keysB = new Set(filesB.map((e) => e.key));

    const added: string[] = [];
    const modified: string[] = [];
    const removed: string[] = [];

    for (const entry of filesB) {
      if (!keysA.has(entry.key)) {
        added.push(entry.key);
      } else {
        const aEntry = filesA.find((e) => e.key === entry.key)!;
        if (!aEntry.versionId.equals(entry.versionId)) {
          modified.push(entry.key);
        }
      }
    }
    for (const entry of filesA) {
      if (!keysB.has(entry.key)) {
        removed.push(entry.key);
      }
    }

    const files: Array<{ key: string; action: BusinessCodeBaseFileChangeAction }> = [
      ...added.map((key) => ({ key, action: BusinessCodeBaseFileChangeAction.ADDED })),
      ...modified.map((key) => ({ key, action: BusinessCodeBaseFileChangeAction.MODIFIED })),
      ...removed.map((key) => ({ key, action: BusinessCodeBaseFileChangeAction.REMOVED })),
    ];

    return {
      summary: { added, modified, removed },
      files,
    };
  }

  // ── File Version Diff ──────────────────────────────────────────────────────

  async diffFileVersions(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    versionIdA: ObjectId,
    versionIdB: ObjectId,
  ): Promise<BusinessCodeBaseFileVersionDiffResponse> {
    const versionDocA = await this.fileVersions.findOne({ _id: versionIdA });
    const versionDocB = await this.fileVersions.findOne({ _id: versionIdB });

    if (!versionDocA) throw new Error(`Version not found: ${versionIdA}`);
    if (!versionDocB) throw new Error(`Version not found: ${versionIdB}`);

    const contentA = (await this.fileBackend.get(versionDocA)) ?? '';
    const contentB = (await this.fileBackend.get(versionDocB)) ?? '';

    const linesA = contentA.split('\n');
    const linesB = contentB.split('\n');

    const hunks = computeLineDiff(linesA, linesB);

    let addedLines = 0;
    let removedLines = 0;
    for (const hunk of hunks) {
      addedLines += hunk.added.length;
      removedLines += hunk.removed.length;
    }

    return {
      versionAId: versionIdA,
      versionBId: versionIdB,
      hunks,
      stats: { addedLines, removedLines },
    };
  }

  // ── Environment management ────────────────────────────────────────────────

  async updateEnvironmentSalesAssistantQuickConfig(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    envName: string,
    config: SalesAssistantQuickConfigDoc,
  ): Promise<void> {
    const now = new Date();
    await this.businesses.updateOne(
      { _id: businessEntityId, tenantId },
      { $set: { [`${envPath(envName, 'salesAssistantQuickConfig')}`]: config, updatedAt: now } },
    );
  }

  async createEnvironment(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    envName: string,
    copyFrom?: string,
  ): Promise<void> {
    const head = await this.getCodeBaseHead(tenantId, businessEntityId);
    if (!head) throw new Error('Code base head not initialized');
    if (head.environments[envName]) throw new Error(`Environment "${envName}" already exists`);

    const now = new Date();
    const sourceEnv = copyFrom ? head.environments[copyFrom] : undefined;

    const gen: BusinessCodeBaseGenerationDoc = {
      _id: new ObjectId(),
      tenantId,
      businessEntityId,
      environment: envName,
      files: sourceEnv ? [] : [],
      diffSummary: { added: [], modified: [], removed: [] },
      validationResults: { passed: true, errors: [] },
      state: BusinessCodeBaseGenerationState.DRAFT,
      message: `Created environment "${envName}"`,
      author: 'system',
      createdAt: now,
    };
    await this.generations.insertOne(gen);

    const newEnvHead: BusinessCodeBaseEnvironmentHeadDoc = {
      currentGenerationId: gen._id,
      salesAssistantQuickConfig: sourceEnv?.salesAssistantQuickConfig
        ? { ...sourceEnv.salesAssistantQuickConfig }
        : { ...DEFAULT_SALES_ASSISTANT_QUICK_CONFIG },
    };

    await this.businesses.updateOne(
      { _id: businessEntityId, tenantId },
      { $set: { [`codeBase.environments.${envName}`]: newEnvHead, updatedAt: now } },
    );
  }

  async deleteEnvironment(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    envName: string,
  ): Promise<void> {
    if (envName === BusinessCodeBaseEnvironmentName.NEXT || envName === BusinessCodeBaseEnvironmentName.LIVE) {
      throw new Error(`Cannot delete built-in environment "${envName}"`);
    }
    const head = await this.getCodeBaseHead(tenantId, businessEntityId);
    if (!head) throw new Error('Code base head not initialized');
    if (!head.environments[envName]) throw new Error(`Environment "${envName}" not found`);

    const now = new Date();
    await this.businesses.updateOne(
      { _id: businessEntityId, tenantId },
      { $unset: { [`codeBase.environments.${envName}`]: '' }, $set: { updatedAt: now } },
    );
  }

  // ── Private mappers ───────────────────────────────────────────────────────

  private toGeneration(doc: BusinessCodeBaseGenerationDoc): BusinessCodeBaseGeneration {
    return {
      _id: doc._id,
      tenantId: doc.tenantId,
      businessEntityId: doc.businessEntityId,
      environment: doc.environment,
      files: doc.files,
      parentGenerationId: doc.parentGenerationId,
      diffSummary: doc.diffSummary,
      validationResults: doc.validationResults,
      state: doc.state,
      message: doc.message,
      author: doc.author,
      domainsTouched: doc.domainsTouched,
      sealedAt: doc.sealedAt,
      createdAt: doc.createdAt,
      approvedAt: doc.approvedAt,
      promotedAt: doc.promotedAt,
      rolledBackAt: doc.rolledBackAt,
      rejectedAt: doc.rejectedAt,
    };
  }
}
