import { tool } from 'langchain';
import { z } from 'zod';
import { getLogger } from '@logtape/logtape';
import type { SalesAssistantSkillBuilderSkillFileBackend } from '../sales-assistant-skill-builder-skill-file-backend.js';

const logger = getLogger(['ai-agents', 'sales-assistant-skill-builder', 'delete-tool']);

export function buildDeleteSalesAssistantSkillFileTool(backend: SalesAssistantSkillBuilderSkillFileBackend) {
  return tool(
    async ({ skillName }) => {
      logger.info('delete_skill_file called for "{skillName}"', { skillName });
      const result = await backend.softDeleteSkill(skillName);
      if (!result.ok) {
        logger.warn('delete_skill_file failed for "{skillName}": {error}', { skillName, error: result.error });
      }
      return result.ok ? `Soft-deleted skill "${skillName}"` : result.error;
    },
    {
      name: 'delete_skill_file',
      description:
        'Soft-delete an entire sales assistant skill and all its files by skill name. ' +
        'This sets deletedAt on the skill metadata — files are not physically removed. ' +
        'Use this when a skill is no longer needed. ' +
        'Requires the exact skill name (e.g. "pricing-rules", "faq").',
      schema: z.object({
        skillName: z
          .string()
          .describe(
            'The name of the skill to delete (e.g. "pricing-rules", "menu-router", "faq"). ' +
              'Must match the existing skill name exactly.',
          ),
      }),
    },
  );
}
