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

export function buildAskUserTool() {
  const askUserSchema = z.object({
    question: z.string().describe('The question to ask the user'),
  });
  return tool(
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
}

export function buildGetSkillStatusTool(
  skillMetadata: Pick<SkillMetadataService, 'getSkillStatus'>,
  stagingAreaId: ObjectId,
) {
  return tool(
    async () => {
      logger.info('get_skill_status');
      const status = await skillMetadata.getSkillStatus(stagingAreaId);
      return JSON.stringify(status);
    },
    {
      name: 'get_skill_status',
      description: 'Get current skill versions, dependencies, and dirty skills.',
      schema: z.object({}),
    },
  );
}

export function buildMarkSkillsCleanTool(
  skillMetadata: Pick<SkillMetadataService, 'markClean'>,
  stagingAreaId: ObjectId,
) {
  const schema = z.object({
    skillNames: z.array(z.string()).describe('List of skill names to mark as clean'),
  });
  return tool(
    async ({ skillNames }: z.infer<typeof schema>) => {
      logger.info('mark_skills_clean {skills}', { skills: skillNames });
      await skillMetadata.markClean(stagingAreaId, skillNames);
      return `Marked ${skillNames.join(', ')} as clean`;
    },
    {
      name: 'mark_skills_clean',
      description: 'Mark skills as clean after successful resource regeneration.',
      schema,
    },
  );
}

export function buildGradeCascadeTool(
  skillMetadata: Pick<SkillMetadataService, 'getSkillStatus'>,
  stagingAreaId: ObjectId,
) {
  return tool(
    async () => {
      logger.info('grade_cascade');
      const status = await skillMetadata.getSkillStatus(stagingAreaId);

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

      const allPassed = criteria.every((c) => c.passed);
      const result = allPassed ? 'satisfied' : 'needs_revision';

      return JSON.stringify({
        result,
        criteria,
        explanation: allPassed
          ? 'All criteria satisfied. Ready to commit.'
          : `${criteria.filter((c) => !c.passed).length} criteria failed. Continue regenerating.`,
      } satisfies GradeCascadeResult);
    },
    {
      name: 'grade_cascade',
      description:
        'Grade the cascade against rubric criteria. Returns per-criterion verdicts. Use after regenerating to check if more work is needed.',
      schema: z.object({}),
    },
  );
}

export function buildCommitChangesTool(
  skillMetadata: Pick<SkillMetadataService, 'validateCommit'>,
  stagingAreaId: ObjectId,
  commitFn?: (message: string) => Promise<void>,
) {
  const schema = z.object({
    message: z.string().describe('Commit message describing what changed'),
  });
  return tool(
    async ({ message }: z.infer<typeof schema>) => {
      logger.info('commit_changes: {message}', { message });
      if (!commitFn) return 'Error: Commit not available in this context';

      const validation = await skillMetadata.validateCommit(stagingAreaId);
      if (!validation.ready) {
        return JSON.stringify({
          error: 'Cannot commit: staging area is not ready',
          missing: validation.missing,
          hint: 'Ensure dirty skills are regenerated (task skill-code-generator) until grade_cascade is satisfied.',
        });
      }

      // Safety net: always require human approval before sealing staging area
      const decision = interrupt({
        actionRequests: [{
          name: 'commit_changes',
          args: { message },
          allowedDecisions: ['approve', 'reject'],
        }],
        reviewConfigs: [{
          actionName: 'commit_changes',
          allowedDecisions: ['approve', 'reject'],
        }],
      }) as { type?: string };

      if (decision?.type !== 'approve') {
        return 'Commit rejected by user';
      }

      try {
        await commitFn(message);
        return `Committed: ${message}`;
      } catch (err) {
        return `Error: ${err instanceof Error ? err.message : String(err)}`;
      }
    },
    {
      name: 'commit_changes',
      description:
        'Commit all changes by sealing the staging area into a new generation. ' +
        'Refuses if dirty skills remain. ALWAYS requires human approval.',
      schema,
    },
  );
}

/** Tools exposed to the main (owner-facing) agent. */
export function buildMainVersioningTools(
  skillMetadata: SkillMetadataService,
  stagingAreaId: ObjectId,
  commitFn?: (message: string) => Promise<void>,
) {
  return [
    buildAskUserTool(),
    buildGetSkillStatusTool(skillMetadata, stagingAreaId),
    buildCommitChangesTool(skillMetadata, stagingAreaId, commitFn),
  ];
}

/** Tools exposed to the skill-code-generator subagent. */
export function buildCodegenVersioningTools(
  skillMetadata: SkillMetadataService,
  stagingAreaId: ObjectId,
) {
  return [
    buildGetSkillStatusTool(skillMetadata, stagingAreaId),
    buildMarkSkillsCleanTool(skillMetadata, stagingAreaId),
    buildGradeCascadeTool(skillMetadata, stagingAreaId),
  ];
}

/**
 * @deprecated Prefer buildMainVersioningTools / buildCodegenVersioningTools.
 * Kept for any external callers that still import buildVersioningTools.
 */
export function buildVersioningTools(
  skillMetadata: SkillMetadataService,
  stagingAreaId: ObjectId,
  commitFn?: (message: string) => Promise<void>,
) {
  return [
    ...buildMainVersioningTools(skillMetadata, stagingAreaId, commitFn),
    buildMarkSkillsCleanTool(skillMetadata, stagingAreaId),
    buildGradeCascadeTool(skillMetadata, stagingAreaId),
  ];
}
