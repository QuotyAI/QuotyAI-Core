/**
 * Sales Assistant Skills Service
 *
 * Domain: skills — abstraction over codebase files.
 * Loads skill files from codebase generations and provides skill metadata.
 */
import { injectable } from 'tsyringe';
import type { ObjectId } from 'mongodb';
import type { SalesAssistantLoadedSkill } from '../../collections/assistants.collections.js';
import { SkillNodeLoader, LOCKED_SKILL_NAMES, BusinessCodeBaseEnvironmentName } from '../../schemas/enums.schema.js';
import type { BusinessCodeBaseHeadDoc } from '../../collections/business-code-base.collections.js';
import { BusinessCodeBaseStorageService } from '../../storage/codebase/business-code-base-ide.service.js';

const DEFAULT_ENVIRONMENT = BusinessCodeBaseEnvironmentName.LIVE;

@injectable()
export class SkillsService {
  constructor(private readonly codeBaseStorage: BusinessCodeBaseStorageService) {}

  private resolveGenerationId(head: BusinessCodeBaseHeadDoc, environment: string): ObjectId | null {
    const env = head.environments[environment];
    return env?.currentGenerationId ?? null;
  }

  async loadSkillsByLockedBy(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    lockedBy: SkillNodeLoader,
    environment: string = DEFAULT_ENVIRONMENT,
  ): Promise<SalesAssistantLoadedSkill[]> {
    const head = await this.codeBaseStorage.getCodeBaseHead(tenantId, businessEntityId);
    if (!head) return [];

    const genId = this.resolveGenerationId(head, environment);
    if (!genId) return [];

    const prefix = `/sales-assistant/skills/`;
    const objects = await this.codeBaseStorage.listKeysUnderPrefix(environment, genId, prefix);

    const skillDirName = LOCKED_SKILL_NAMES[lockedBy];
    const skillPrefix = `${prefix}${skillDirName}/`;
    const skillObjects = objects.filter((o) => o.key.startsWith(skillPrefix));

    if (skillObjects.length === 0) return [];

    const allContent: string[] = [];
    const allCode: string[] = [];

    for (const obj of skillObjects) {
      allContent.push(obj.content);
      allCode.push(obj.content);
    }

    return [{
      skillId: skillDirName,
      skillName: skillDirName,
      lockedBy,
      skillContent: allContent.join('\n'),
      generatedCode: allCode.join('\n'),
    }];
  }

  async loadAllSkills(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    environment: string = DEFAULT_ENVIRONMENT,
  ): Promise<SalesAssistantLoadedSkill[]> {
    const head = await this.codeBaseStorage.getCodeBaseHead(tenantId, businessEntityId);
    if (!head) return [];

    const genId = this.resolveGenerationId(head, environment);
    if (!genId) return [];

    const prefix = `/sales-assistant/skills/`;
    const objects = await this.codeBaseStorage.listKeysUnderPrefix(environment, genId, prefix);

    const skillMap = new Map<string, string[]>();

    for (const obj of objects) {
      const relativePath = obj.key.slice(prefix.length);
      const slashIdx = relativePath.indexOf('/');
      if (slashIdx === -1) continue;
      const skillDir = relativePath.slice(0, slashIdx);

      let files = skillMap.get(skillDir);
      if (!files) {
        files = [];
        skillMap.set(skillDir, files);
      }
      files.push(obj.content);
    }

    const result: SalesAssistantLoadedSkill[] = [];
    for (const [skillDir, files] of skillMap) {
      const lockedByEntry = Object.entries(LOCKED_SKILL_NAMES).find(([, name]) => name === skillDir);
      const lockedBy = lockedByEntry ? lockedByEntry[0] as SkillNodeLoader : undefined;

      result.push({
        skillId: skillDir,
        skillName: skillDir,
        lockedBy,
        skillContent: files.join('\n'),
        generatedCode: files.join('\n'),
      });
    }

    return result;
  }

  async findSkillFileContent(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    skillDirName: string,
    filePath: string,
    environment: string = DEFAULT_ENVIRONMENT,
  ): Promise<string | undefined> {
    const head = await this.codeBaseStorage.getCodeBaseHead(tenantId, businessEntityId);
    if (!head) return undefined;

    const genId = this.resolveGenerationId(head, environment);
    if (!genId) return undefined;

    const key = `/sales-assistant/skills/${skillDirName}${filePath}`;
    return this.codeBaseStorage.resolveKeyFromGeneration(environment, genId, key);
  }

  async findLatestSkillVersion(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    skillName: string,
    environment: string = DEFAULT_ENVIRONMENT,
  ): Promise<{ name: string; lockedBy?: string } | null> {
    const head = await this.codeBaseStorage.getCodeBaseHead(tenantId, businessEntityId);
    if (!head) return null;

    const genId = this.resolveGenerationId(head, environment);
    if (!genId) return null;

    const prefix = `/sales-assistant/skills/${skillName}/`;
    const objects = await this.codeBaseStorage.listKeysUnderPrefix(environment, genId, prefix);

    if (objects.length === 0) return null;

    const lockedByEntry = Object.entries(LOCKED_SKILL_NAMES).find(([, name]) => name === skillName);
    return {
      name: skillName,
      lockedBy: lockedByEntry ? lockedByEntry[0] : undefined,
    };
  }

  async hasSkillFile(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    skillDirName: string,
    filePath: string,
    environment: string = DEFAULT_ENVIRONMENT,
  ): Promise<boolean> {
    const content = await this.findSkillFileContent(tenantId, businessEntityId, skillDirName, filePath, environment);
    return content !== undefined;
  }

  isLockedSkill(skillDir: string): boolean {
    return Object.values(LOCKED_SKILL_NAMES).includes(skillDir as any);
  }
}
