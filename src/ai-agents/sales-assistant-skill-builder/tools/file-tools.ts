import { tool } from 'langchain';
import { z } from 'zod';
import { getLogger } from '@logtape/logtape';
import type { SkillFileBackend } from '../types.js';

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
      description: 'Read a file from the sales assistant skill filesystem. Returns file content as string.',
      schema,
    },
  );
}

export function buildSkillFileWriteTool(backend: Pick<SkillFileBackend, 'write'>) {
  const schema = z.object({
    filePath: z.string().describe('Absolute path to the skill file (e.g. /pricing-rules/scripts/function.js)'),
    content: z.string().describe('Content to write to the file'),
  });
  return tool(
    async ({ filePath, content }: z.infer<typeof schema>) => {
      logger.info('write_skill_file "{filePath}"', { filePath });
      const result = await backend.write(filePath, content);
      if (result.error) {
        logger.warn('write_skill_file failed for "{filePath}": {error}', { filePath, error: result.error });
        return `Error: ${result.error}`;
      }
      return `Written to ${filePath}`;
    },
    {
      name: 'write_skill_file',
      description: 'Write content to a file in the sales assistant skill filesystem.',
      schema,
    },
  );
}

export function buildSkillFileEditTool(backend: Pick<SkillFileBackend, 'edit'>) {
  const schema = z.object({
    filePath: z.string().describe('Absolute path to the skill file'),
    oldString: z.string().describe('The exact string content to be replaced'),
    newString: z.string().describe('The new string content to replace it with'),
    replaceAll: z.boolean().optional().describe('If true, replaces all occurrences.'),
  });
  return tool(
    async ({ filePath, oldString, newString, replaceAll }: z.infer<typeof schema>) => {
      logger.info('edit_skill_file "{filePath}"', { filePath });
      const result = await backend.edit(filePath, oldString, newString, replaceAll);
      if (result.error) {
        logger.warn('edit_skill_file failed for "{filePath}": {error}', { filePath, error: result.error });
        return `Error: ${result.error}`;
      }
      return `Updated ${filePath}`;
    },
    {
      name: 'edit_skill_file',
      description: 'Replace an existing substring (oldString) with a new substring (newString) in a file.',
      schema,
    },
  );
}
