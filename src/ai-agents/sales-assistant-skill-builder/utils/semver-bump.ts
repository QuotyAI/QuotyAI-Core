/**
 * Pure semver helpers for skill versioning (unit-testable without Mongo).
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const semver = require('semver') as {
  inc(version: string, release: 'major' | 'minor' | 'patch'): string | null;
  valid(version: string): string | null;
};

export type SkillChangeType = 'major' | 'minor' | 'patch';

/** Compute the next skill version from current + change type. */
export function computeNextVersion(
  current: string | undefined | null,
  changeType: SkillChangeType = 'patch',
): string {
  const raw = current && current.length > 0 ? current : '0.0.0';
  const base = semver.valid(raw) ? raw : '0.0.0';
  return semver.inc(base, changeType) ?? '0.0.1';
}

/**
 * Collect skill names that should be marked dirty after a version bump.
 * - Always includes the changed skill
 * - Always includes range-stale dependents
 * - On major/minor, also includes all graph dependents (regardless of range)
 */
export function collectDirtySkillNames(params: {
  skillName: string;
  newVersion: string;
  changeType: SkillChangeType;
  /** skills that depend on skillName with a range that is no longer satisfied */
  rangeStale: string[];
  /** all skills that declare any dependency on skillName */
  graphDependents: string[];
}): string[] {
  const dirty = new Set<string>([params.skillName]);
  for (const s of params.rangeStale) dirty.add(s);
  if (params.changeType === 'major' || params.changeType === 'minor') {
    for (const s of params.graphDependents) dirty.add(s);
  }
  return [...dirty];
}
