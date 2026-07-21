/**
 * Main-agent knowledge-base tools: read any skill file; write only skill.md / reference.md
 * with automatic version bump + dirty tracking (staging).
 */
import { tool } from 'langchain';
import { z } from 'zod';
import { getLogger } from '@logtape/logtape';
import type { ObjectId } from 'mongodb';
import type { SkillFileBackend } from '../types.js';
import type { SkillMetadataService, SkillChangeType } from '../../../storage/codebase/skill-metadata.service.js';
import { LOCKED_SKILL_NAMES } from '../../../schemas/enums.schema.js';
import {
  isKbDocPath,
  skillNameFromPath,
  normalizeSkillPath,
  KB_DOC_PATH_HINT,
} from './path-guards.js';

const LOCKED_SKILL_DIRS = new Set(Object.values(LOCKED_SKILL_NAMES));

const logger = getLogger(['skill-builder-deep-agent']);

export function buildSkillFileReadTool(backend: Pick<SkillFileBackend, 'read'>) {
  const schema = z.object({
    filePath: z.string().describe('Absolute path to the skill file (e.g. /pricing-rules/reference.md)'),
  });
  return tool(
    async ({ filePath }: z.infer<typeof schema>) => {
      logger.info('read_skill_file "{filePath}"', { filePath });
      const result = await backend.read(filePath);
      if (result.error) {
        logger.warn('read_skill_file failed for "{filePath}": {error}', { filePath, error: result.error });
        return `Error: ${result.error}`;
      }
      return typeof result.content === 'string' ? result.content : '';
    },
    {
      name: 'read_skill_file',
      description:
        'Read a file from the sales assistant skill filesystem (docs or resources). Returns file content as string.',
      schema,
    },
  );
}

/**
 * Atomically update a knowledge doc (skill.md | reference.md), auto-bump skill version,
 * and mark the skill (and dependents when needed) dirty for codegen.
 */
export function buildUpdateKbTool(
  backend: Pick<SkillFileBackend, 'write' | 'edit'>,
  skillMetadata: Pick<SkillMetadataService, 'bumpSkillVersion'>,
  stagingAreaId: ObjectId,
) {
  const schema = z.object({
    filePath: z
      .string()
      .describe('Absolute path to skill.md or reference.md only (e.g. /offerings/reference.md)'),
    mode: z.enum(['edit', 'write']).describe('edit = surgical string replacement, write = full file overwrite'),
    oldString: z.string().optional().describe('String to replace (required for edit mode)'),
    newString: z.string().optional().describe('Replacement string (required for edit mode)'),
    replaceAll: z.boolean().optional().describe('If true, replaces all occurrences (edit mode only)'),
    content: z.string().optional().describe('Full file content (required for write mode)'),
    changeType: z
      .enum(['major', 'minor', 'patch'])
      .optional()
      .describe(
        'Semver bump: major=breaking removal/rename, minor=new offering/field, patch=typo/wording. Default: patch',
      ),
    dependencies: z
      .object({})
      .catchall(z.string())
      .optional()
      .describe('Optional dependency ranges to set on this skill (e.g. { "offerings": ">=2.0.0 <3.0.0" })'),
  });

  return tool(
    async (params: z.infer<typeof schema>) => {
      const {
        filePath,
        mode,
        oldString,
        newString,
        replaceAll,
        content,
        changeType = 'patch',
        dependencies,
      } = params;

      const norm = normalizeSkillPath(filePath);
      if (!isKbDocPath(norm)) {
        return `Error: update_kb may only write skill.md or reference.md. ${KB_DOC_PATH_HINT} Got: ${norm}`;
      }

      const skillName = skillNameFromPath(norm);
      if (!skillName) {
        return `Error: could not determine skill name from path: ${norm}`;
      }

      if (norm.endsWith('/skill.md') && LOCKED_SKILL_DIRS.has(skillName)) {
        return `Error: skill.md for locked skill "${skillName}" is platform-owned and cannot be edited. Edit reference.md instead.`;
      }

      logger.info('update_kb "{filePath}" mode={mode} skill={skill} changeType={changeType}', {
        filePath: norm,
        mode,
        skill: skillName,
        changeType,
      });

      if (mode === 'edit') {
        if (!oldString || newString === undefined) {
          return 'Error: edit mode requires oldString and newString';
        }
        const editResult = await backend.edit(norm, oldString, newString, replaceAll);
        if (editResult.error) {
          return `Error editing file: ${editResult.error}`;
        }
      } else {
        if (content === undefined) {
          return 'Error: write mode requires content';
        }
        const writeResult = await backend.write(norm, content);
        if (writeResult.error) {
          return `Error writing file: ${writeResult.error}`;
        }
      }

      const bump = await skillMetadata.bumpSkillVersion(
        stagingAreaId,
        skillName,
        changeType as SkillChangeType,
        dependencies,
      );

      return JSON.stringify({
        fileUpdated: true,
        filePath: norm,
        skillName,
        version: bump.version,
        changeType,
        staleSkills: bump.staleSkills,
        dirtySkills: bump.dirtySkills,
        nextStep:
          bump.dirtySkills.length > 0
            ? 'After finishing all knowledge edits for this turn, delegate to skill-code-generator via the task tool.'
            : 'No dirty skills.',
      });
    },
    {
      name: 'update_kb',
      description:
        'Update skill.md or reference.md and auto-bump the skill version (staging). Marks the skill dirty. ' +
        'Locked skills (locked_by set) only allow reference.md edits — skill.md is platform-owned. ' +
        'Do NOT use for schemas/scripts — those are regenerated by skill-code-generator. ' +
        'After all planned knowledge edits, call task(skill-code-generator) if dirtySkills is non-empty.',
      schema,
    },
  );
}
