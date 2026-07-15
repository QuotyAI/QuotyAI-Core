import { injectable } from 'tsyringe';
import { ObjectId } from 'mongodb';
import { getLogger } from '@logtape/logtape';
import { createRequire } from 'node:module';
import { QuotyAIMongoDb } from '../../config/database.config.js';

const logger = getLogger(['skill-metadata-service']);

const require = createRequire(import.meta.url);
const semver = require('semver') as { satisfies(version: string, range: string): boolean };

export interface SkillStatus {
  versions: Record<string, string>;
  dependencies: Record<string, Record<string, string>>;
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

    const staleSkills = await this.detectStaleSkills(stagingAreaId, skillName, newVersion);
    if (staleSkills.length > 0) {
      await this.markDirty(stagingAreaId, staleSkills);
    }

    return staleSkills;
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

  async validateCommit(stagingAreaId: ObjectId): Promise<{ ready: boolean; missing: string[] }> {
    const stagingArea = await this.stagingAreas.findOne({ _id: stagingAreaId });
    if (!stagingArea) return { ready: false, missing: ['Staging area not found'] };

    const missing: string[] = [];

    // Check all dirty skills have pending edits
    for (const skill of stagingArea.dirtySkills ?? []) {
      const hasEdit = (stagingArea.pendingEdits ?? []).some(
        (e: { key: string }) => e.key.includes(`/${skill}/`),
      );
      if (!hasEdit) {
        missing.push(`${skill} needs regeneration`);
      }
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
}
