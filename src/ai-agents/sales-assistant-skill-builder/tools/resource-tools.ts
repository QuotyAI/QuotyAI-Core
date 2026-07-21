/**
 * Codegen-subagent tools: write generated resources only (schema/, scripts/, tools/, config/).
 */
import { tool } from 'langchain';
import { z } from 'zod';
import { getLogger } from '@logtape/logtape';
import type { SkillFileBackend } from '../types.js';
import {
  isResourcePath,
  normalizeSkillPath,
  RESOURCE_PATH_HINT,
} from './path-guards.js';

const logger = getLogger(['skill-builder-deep-agent']);

export function buildWriteResourceTool(backend: Pick<SkillFileBackend, 'write'>) {
  const schema = z.object({
    filePath: z
      .string()
      .describe(
        'Absolute resource path under schema/, scripts/, tools/, or config/ (e.g. /offerings/schema/schema.json)',
      ),
    content: z.string().describe('Content to write to the file'),
  });

  return tool(
    async ({ filePath, content }: z.infer<typeof schema>) => {
      const norm = normalizeSkillPath(filePath);
      if (!isResourcePath(norm)) {
        return `Error: write_resource may only write resource paths. ${RESOURCE_PATH_HINT} Got: ${norm}`;
      }

      logger.info('write_resource "{filePath}"', { filePath: norm });
      const result = await backend.write(norm, content);
      if (result.error) {
        logger.warn('write_resource failed for "{filePath}": {error}', { filePath: norm, error: result.error });
        return `Error: ${result.error}`;
      }
      return `Written to ${norm}`;
    },
    {
      name: 'write_resource',
      description:
        'Write generated skill resources (schema/, scripts/, tools/, config/). ' +
        'Never use for skill.md or reference.md — those are knowledge docs owned by the main agent.',
      schema,
    },
  );
}
