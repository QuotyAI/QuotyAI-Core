import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { getLogger } from '@logtape/logtape';
import { createRequire } from 'node:module';
import { QuotyAIMongoDb } from '../../config/database.config.js';
import {
  computeNextVersion,
  collectDirtySkillNames,
  type SkillChangeType,
} from '../../ai-agents/sales-assistant-skill-builder/utils/semver-bump.js';

const logger = getLogger(['skill-metadata-service']);

const require = createRequire(import.meta.url);
const semver = require('semver') as {
  satisfies(version: string, range: string): boolean;
};

export type { SkillChangeType } from '../../ai-agents/sales-assistant-skill-builder/utils/semver-bump.js';

export interface SkillStatus {
  versions: Record<string, string>;
  dependencies: Record<string, Record<string, string>>;
  dirtySkills: string[];
}

export interface BumpSkillVersionResult {
  version: string;
  /** Skills other than the edited one that need regeneration. */
  staleSkills: string[];
  /** Full dirty set after this update (includes the edited skill). */
  dirtySkills: string[];
}

@injectable()
export class SkillMetadataService {
  constructor(private readonly db: QuotyAIMongoDb) {}

  private get stagingAreas() {
    return this.db.collection('business-code-base-staging-areas');
  }

  async getSkillVersions(stagingAreaId: ObjectId): Promise<Record<string, string>> {
    const stagingArea = await this.stagingAreas.findOne({ _id: stagingAreaId });
    return stagingArea?.skillVersions ?? {};
  }

  async getSkillStatus(stagingAreaId: ObjectId): Promise<SkillStatus> {
    const stagingArea = await this.stagingAreas.findOne({ _id: stagingAreaId });
    return {
      versions: stagingArea?.skillVersions ?? {},
      dependencies: stagingArea?.skillDependencies ?? {},
      dirtySkills: stagingArea?.dirtySkills ?? [],
    };
  }

  /**
   * Auto-bump a skill version (semver) and mark dirty for staging.
   * Always marks the edited skill dirty so resources are regenerated.
   * major/minor also mark graph dependents dirty; patch only marks range-stale dependents.
   */
  async bumpSkillVersion(
    stagingAreaId: ObjectId,
    skillName: string,
    changeType: SkillChangeType = 'patch',
    dependencies?: Record<string, string>,
  ): Promise<BumpSkillVersionResult> {
    const status = await this.getSkillStatus(stagingAreaId);
    const current = status.versions[skillName] ?? '0.0.0';
    const newVersion = computeNextVersion(current, changeType);

    logger.info('bumpSkillVersion {skillName} {from} → {to} ({changeType})', {
      skillName,
      from: current,
      to: newVersion,
      changeType,
    });

    const setFields: Record<string, unknown> = {
      [`skillVersions.${skillName}`]: newVersion,
      updatedAt: new Date(),
    };
    if (dependencies !== undefined) {
      setFields[`skillDependencies.${skillName}`] = dependencies;
    }

    await this.stagingAreas.updateOne(
      { _id: stagingAreaId },
      { $set: setFields },
    );

    const toDirty = await this.collectDirtySkills(stagingAreaId, skillName, newVersion, changeType);
    await this.markDirty(stagingAreaId, toDirty);

    const updated = await this.getSkillStatus(stagingAreaId);
    const staleSkills = toDirty.filter((s) => s !== skillName);

    return {
      version: newVersion,
      staleSkills,
      dirtySkills: updated.dirtySkills,
    };
  }

  /**
   * Explicit version set (legacy / advanced). Always marks the skill itself dirty
   * and cascade-marks dependents (treated as a minor-or-greater change).
   */
  async updateSkillVersion(
    stagingAreaId: ObjectId,
    skillName: string,
    newVersion: string,
    dependencies: Record<string, string>,
  ): Promise<string[]> {
    logger.info('updateSkillVersion {skillName} → {version}', { skillName, version: newVersion });

    await this.stagingAreas.updateOne(
      { _id: stagingAreaId },
      {
        $set: {
          [`skillVersions.${skillName}`]: newVersion,
          [`skillDependencies.${skillName}`]: dependencies,
          updatedAt: new Date(),
        },
      },
    );

    const toDirty = await this.collectDirtySkills(stagingAreaId, skillName, newVersion, 'minor');
    await this.markDirty(stagingAreaId, toDirty);

    return toDirty.filter((s) => s !== skillName);
  }

  async detectStaleSkills(
    stagingAreaId: ObjectId,
    changedSkill: string,
    newVersion: string,
  ): Promise<string[]> {
    const stagingArea = await this.stagingAreas.findOne({ _id: stagingAreaId });
    if (!stagingArea?.skillDependencies) return [];

    const stale: string[] = [];
    const dependencies = (stagingArea.skillDependencies ?? {}) as Record<string, Record<string, string>>;
    for (const [skill, deps] of Object.entries(dependencies)) {
      const range = deps[changedSkill];
      if (range && !semver.satisfies(newVersion, range)) {
        stale.push(skill);
        logger.info('stale skill: {skill} needs {dep} {range}, has {version}', {
          skill,
          dep: changedSkill,
          range,
          version: newVersion,
        });
      }
    }

    return stale;
  }

  /** All skills that declare a dependency on `skillName`. */
  async findDependents(stagingAreaId: ObjectId, skillName: string): Promise<string[]> {
    const stagingArea = await this.stagingAreas.findOne({ _id: stagingAreaId });
    if (!stagingArea?.skillDependencies) return [];

    const dependencies = (stagingArea.skillDependencies ?? {}) as Record<string, Record<string, string>>;
    return Object.entries(dependencies)
      .filter(([, deps]) => skillName in deps)
      .map(([skill]) => skill);
  }

  async validateCommit(stagingAreaId: ObjectId): Promise<{ ready: boolean; missing: string[] }> {
    const stagingArea = await this.stagingAreas.findOne({ _id: stagingAreaId });
    if (!stagingArea) return { ready: false, missing: ['Staging area not found'] };

    const missing: string[] = [];

    if ((stagingArea.dirtySkills ?? []).length > 0) {
      missing.push(
        `Dirty skills remaining: ${(stagingArea.dirtySkills as string[]).join(', ')}. Run skill-code-generator first.`,
      );
    }

    // Check all dependency ranges are satisfied
    const dependencies = (stagingArea.skillDependencies ?? {}) as Record<string, Record<string, string>>;
    const versions = (stagingArea.skillVersions ?? {}) as Record<string, string>;
    for (const [skill, deps] of Object.entries(dependencies)) {
      for (const [dep, range] of Object.entries(deps)) {
        const depVersion = versions[dep];
        if (depVersion && !semver.satisfies(depVersion, range)) {
          missing.push(`${skill} needs ${dep} ${range}, has ${depVersion}`);
        }
      }
    }

    return { ready: missing.length === 0, missing };
  }

  async markDirty(stagingAreaId: ObjectId, skillNames: string[]): Promise<void> {
    if (skillNames.length === 0) return;
    logger.info('markDirty {skills}', { skills: skillNames });
    await this.stagingAreas.updateOne(
      { _id: stagingAreaId },
      {
        $addToSet: { dirtySkills: { $each: skillNames } },
        $set: { updatedAt: new Date() },
      },
    );
  }

  async markClean(stagingAreaId: ObjectId, skillNames: string[]): Promise<void> {
    logger.info('markClean {skills}', { skills: skillNames });
    await this.stagingAreas.updateOne(
      { _id: stagingAreaId },
      {
        $pull: { dirtySkills: { $in: skillNames } } as any,
        $set: { updatedAt: new Date() },
      } as any,
    );
  }

  private async collectDirtySkills(
    stagingAreaId: ObjectId,
    skillName: string,
    newVersion: string,
    changeType: SkillChangeType,
  ): Promise<string[]> {
    const rangeStale = await this.detectStaleSkills(stagingAreaId, skillName, newVersion);
    const graphDependents = await this.findDependents(stagingAreaId, skillName);
    return collectDirtySkillNames({
      skillName,
      newVersion,
      changeType,
      rangeStale,
      graphDependents,
    });
  }
}
