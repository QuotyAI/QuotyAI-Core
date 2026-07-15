import { tool } from 'langchain';
import { z } from 'zod';
import { getLogger } from '@logtape/logtape';
import { interrupt } from '@langchain/langgraph';
import type { ObjectId } from 'mongodb';
import type { SkillMetadataService } from '../../../storage/codebase/skill-metadata.service.js';
import type { GradeCriterion, GradeCascadeResult } from '../types.js';

import { createRequire } from 'node:module';

const logger = getLogger(['skill-builder-deep-agent']);
const require = createRequire(import.meta.url);
const semver = require('semver') as { satisfies(version: string, range: string): boolean; valid(version: string): string | null };

export function buildVersioningTools(skillMetadata: SkillMetadataService, stagingAreaId: ObjectId, commitFn?: (message: string) => Promise<void>) {
  const askUserSchema = z.object({
    question: z.string().describe('The question to ask the user'),
  });
  const askUser = tool(
    async ({ question }: z.infer<typeof askUserSchema>) => {
      logger.info('ask_user: {question}', { question });
      const response = interrupt({
        type: 'question',
        question,
        message: question,
      }) as { answer?: string };
      return response.answer || 'No response provided';
    },
    {
      name: 'ask_user',
      description: 'Ask the user a question and wait for their response. Use for clarifying questions or suggestions.',
      schema: askUserSchema,
    },
  );

  const updateSkillVersionSchema = z.object({
    skillName: z.string().describe('Skill name (e.g. "offerings", "order-schema")'),
    version: z.string().describe('New semver version (e.g. "2.1.0")'),
    dependencies: z.object({}).catchall(z.string()).describe('Dependency ranges (e.g. { "offerings": ">=2.0.0 <3.0.0" })'),
  });
  const updateSkillVersion = tool(
    async ({ skillName, version, dependencies }: z.infer<typeof updateSkillVersionSchema>) => {
      logger.info('update_skill_version {skill} → {version}', { skill: skillName, version });
      const staleSkills = await skillMetadata.updateSkillVersion(stagingAreaId, skillName, version, dependencies);
      return JSON.stringify({ version, staleSkills });
    },
    {
      name: 'update_skill_version',
      description: 'Update a skill version after editing. Returns list of stale downstream skills.',
      schema: updateSkillVersionSchema,
    },
  );

  const detectStaleSkillsSchema = z.object({
    changedSkill: z.string().describe('The skill that changed'),
    newVersion: z.string().describe('The new version of the changed skill'),
  });
  const detectStaleSkills = tool(
    async ({ changedSkill, newVersion }: z.infer<typeof detectStaleSkillsSchema>) => {
      logger.info('detect_stale_skills {skill} → {version}', { skill: changedSkill, version: newVersion });
      const stale = await skillMetadata.detectStaleSkills(stagingAreaId, changedSkill, newVersion);
      return JSON.stringify({ staleSkills: stale });
    },
    {
      name: 'detect_stale_skills',
      description: 'Detect which downstream skills are stale after a skill version change.',
      schema: detectStaleSkillsSchema,
    },
  );

  const validateCommitSchema = z.object({});
  const validateCommit = tool(
    async () => {
      logger.info('validate_commit');
      const result = await skillMetadata.validateCommit(stagingAreaId);
      return JSON.stringify(result);
    },
    {
      name: 'validate_commit',
      description: 'Validate if all dirty skills have been regenerated and dependency ranges are satisfied.',
      schema: validateCommitSchema,
    },
  );

  const getSkillStatusSchema = z.object({});
  const getSkillStatus = tool(
    async () => {
      logger.info('get_skill_status');
      const status = await skillMetadata.getSkillStatus(stagingAreaId);
      return JSON.stringify(status);
    },
    {
      name: 'get_skill_status',
      description: 'Get current skill versions, dependencies, and dirty skills.',
      schema: getSkillStatusSchema,
    },
  );

  const markSkillsCleanSchema = z.object({
    skillNames: z.array(z.string()).describe('List of skill names to mark as clean'),
  });
  const markSkillsClean = tool(
    async ({ skillNames }: z.infer<typeof markSkillsCleanSchema>) => {
      logger.info('mark_skills_clean {skills}', { skills: skillNames });
      await skillMetadata.markClean(stagingAreaId, skillNames);
      return `Marked ${skillNames.join(', ')} as clean`;
    },
    {
      name: 'mark_skills_clean',
      description: 'Mark skills as clean after successful regeneration.',
      schema: markSkillsCleanSchema,
    },
  );

  const commitChangesSchema = z.object({
    message: z.string().describe('Commit message describing what changed'),
  });
  const commitChanges = tool(
    async ({ message }: z.infer<typeof commitChangesSchema>) => {
      logger.info('commit_changes: {message}', { message });
      if (!commitFn) return 'Error: Commit not available in this context';
      try {
        await commitFn(message);
        return `Committed: ${message}`;
      } catch (err) {
        return `Error: ${err instanceof Error ? err.message : String(err)}`;
      }
    },
    {
      name: 'commit_changes',
      description: 'Commit all changes by sealing the staging area into a new generation. Call after user confirms.',
      schema: commitChangesSchema,
    },
  );

  const gradeCascadeSchema = z.object({});
  const gradeCascade = tool(
    async () => {
      logger.info('grade_cascade');
      const status = await skillMetadata.getSkillStatus(stagingAreaId);
      const validation = await skillMetadata.validateCommit(stagingAreaId);

      const criteria: GradeCriterion[] = [];

      criteria.push({
        name: 'no_dirty_skills',
        passed: status.dirtySkills.length === 0,
        gap: status.dirtySkills.length > 0
          ? `Dirty skills remaining: ${status.dirtySkills.join(', ')}`
          : undefined,
      });

      for (const [skill, deps] of Object.entries(status.dependencies)) {
        for (const [dep, range] of Object.entries(deps)) {
          const depVersion = status.versions[dep];
          if (depVersion) {
            const satisfies = semver.satisfies(depVersion, range);
            criteria.push({
              name: `${skill}_dep_${dep}`,
              passed: satisfies,
              gap: !satisfies ? `${skill} needs ${dep} ${range}, has ${depVersion}` : undefined,
            });
          }
        }
      }

      for (const [skill, version] of Object.entries(status.versions)) {
        const valid = semver.valid(version) !== null;
        criteria.push({
          name: `${skill}_valid_version`,
          passed: valid,
          gap: !valid ? `${skill} has invalid version: ${version}` : undefined,
        });
      }

      const allPassed = criteria.every(c => c.passed);
      const result = allPassed ? 'satisfied' : 'needs_revision';

      return JSON.stringify({
        result,
        criteria,
        explanation: allPassed
          ? 'All criteria satisfied. Ready to commit.'
          : `${criteria.filter(c => !c.passed).length} criteria failed. Continue regenerating.`,
      } satisfies GradeCascadeResult);
    },
    {
      name: 'grade_cascade',
      description: 'Grade the cascade against rubric criteria. Returns per-criterion verdicts. Use after regenerating to check if more work is needed.',
      schema: gradeCascadeSchema,
    },
  );

  return [askUser, updateSkillVersion, detectStaleSkills, validateCommit, getSkillStatus, markSkillsClean, commitChanges, gradeCascade];
}
