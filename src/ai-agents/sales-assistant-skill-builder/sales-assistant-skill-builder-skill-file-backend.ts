import { ObjectId } from 'mongodb';
import { getLogger } from '@logtape/logtape';
import type {
  BackendProtocolV2,
  EditResult,
  FileInfo,
  GlobResult,
  GrepResult,
  LsResult,
  ReadRawResult,
  ReadResult,
  WriteResult,
} from 'deepagents';
import { BusinessCodeBaseStorageService } from '../../storage/codebase/business-code-base-ide.service.js';
import { BusinessCodeBaseEnvironmentName } from '../../schemas/enums.schema.js';

const logger = getLogger(['ai-agents', 'sales-assistant-skill-builder', 'skill-file-backend']);

// ─── Types ────────────────────────────────────────────────────────────────────

interface SkillFileCacheEntry {
  content: string;
  mimeType: string;
  createdAt: string;
  updatedAt: string;
}

interface GrepMatch {
  path: string;
  line: number;
  text: string;
}



// ─── Helpers ──────────────────────────────────────────────────────────────────

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const compileGlob = (pat: string): RegExp => {
  let re = pat
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '{{DOUBLESTAR}}')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  re = re.replace(/\{\{DOUBLESTAR\}\}/g, '.*');
  return new RegExp('^' + re + '$');
};

const MIME_MAP: Record<string, string> = {
  '.json': 'application/json',
  '.js': 'text/javascript',
  '.ts': 'text/typescript',
  '.md': 'text/markdown',
};

function inferMimeType(filePath: string): string {
  const ext = filePath.slice(filePath.lastIndexOf('.'));
  return MIME_MAP[ext] ?? 'text/plain';
}

function normalizePath(p: string): string {
  const clean = p.replace(/\\/g, '/').replace(/\/+$/, '').replace(/^\.?\//, '').toLowerCase();
  if (!clean) throw new Error(`Invalid filePath: '${p}'`);
  if (clean.includes('..')) throw new Error(`Invalid filePath (contains '..'): '${p}'`);
  if (clean.split('/').some((s) => s === '')) throw new Error(`Invalid filePath (empty segment): '${p}'`);
  return `/${clean}`;
}

function normalizeDir(p: string): string {
  if (!p || p === '/') return '/';
  const norm = normalizePath(p).replace(/\/$/, '');
  return norm === '' ? '/' : norm;
}

function parseVirtualPath(virtualPath: string): { skillName: string; skillFilePath: string } {
  const cleaned = virtualPath.startsWith('/') ? virtualPath.slice(1) : virtualPath;
  const slashIndex = cleaned.indexOf('/');
  if (slashIndex === -1) {
    return { skillName: cleaned, skillFilePath: '/skill.md' };
  }
  return {
    skillName: cleaned.slice(0, slashIndex),
    skillFilePath: `/${cleaned.slice(slashIndex + 1)}`,
  };
}

function buildVirtualPath(skillName: string, skillFilePath: string): string {
  const cleaned = skillFilePath.startsWith('/') ? skillFilePath : `/${skillFilePath}`;
  return `/${skillName}${cleaned}`;
}

function buildTypeNameFromSchema(schema: Record<string, unknown>): string {
  const title = schema.title;
  if (typeof title === 'string' && title.length > 0) {
    return title.replace(/[^a-zA-Z0-9]/g, '');
  }
  return 'GeneratedType';
}

// ─── Backend ──────────────────────────────────────────────────────────────────

/**
 * BackendProtocolV2 implementation for skill files.
 *
 * Reads files from a codebase environment and writes directly to it
 * (each write creates a new version, forks the generation, and swaps the
 * environment pointer atomically).
 */
export class SalesAssistantSkillBuilderSkillFileBackend implements BackendProtocolV2 {
  private readonly fileCache = new Map<string, SkillFileCacheEntry>();

  constructor(
    private readonly businessEntityId: ObjectId,
    private readonly tenantId: ObjectId,
    private readonly codeBaseStorage: BusinessCodeBaseStorageService,
    private readonly environmentName: BusinessCodeBaseEnvironmentName = BusinessCodeBaseEnvironmentName.LIVE,
  ) {}

  async initialize(): Promise<void> {
    const head = await this.codeBaseStorage.getCodeBaseHead(this.tenantId, this.businessEntityId);
    if (!head) {
      logger.debug('No code base head found for environment {env}', { env: this.environmentName });
      return;
    }

    const env = head.environments[this.environmentName];
    if (!env) {
      logger.debug('Environment {env} not found', { env: this.environmentName });
      return;
    }

    const prefix = '/sales-assistant/skills/';
    const objects = await this.codeBaseStorage.listKeysUnderPrefix(this.environmentName, env.currentGenerationId, prefix);

    for (const obj of objects) {
      this.fileCache.set(obj.key, {
        content: obj.content,
        mimeType: inferMimeType(obj.key),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    logger.debug('Initialized backend for environment {env} with {count} files', { env: this.environmentName, count: this.fileCache.size });
  }

  // ── BackendProtocolV2 ─────────────────────────────────────────────────────

  async read(filePath: string, offset = 0, limit = 500): Promise<ReadResult> {
    const norm = normalizePath(filePath);
    const file = this.fileCache.get(norm);
    if (!file) return { error: `File '${filePath}' not found` };
    const lines = file.content.split('\n');
    return { content: lines.slice(offset, offset + limit).join('\n'), mimeType: file.mimeType };
  }

  async readRaw(filePath: string): Promise<ReadRawResult> {
    const norm = normalizePath(filePath);
    const file = this.fileCache.get(norm);
    if (!file) return { error: `File '${filePath}' not found` };
    return {
      data: {
        content: file.content,
        mimeType: file.mimeType,
        created_at: file.createdAt,
        modified_at: file.updatedAt,
      },
    };
  }

  async write(filePath: string, content: string): Promise<WriteResult> {
    const norm = normalizePath(filePath);
    logger.info('write "{filePath}" (env={env})', { filePath: norm, env: this.environmentName });

    await this.codeBaseStorage.writeFile(
      this.tenantId, this.businessEntityId, this.environmentName,
      norm, content, inferMimeType(norm),
    );

    await this.updateCache(norm, content);
    return { path: norm, filesUpdate: null };
  }

  async edit(filePath: string, oldString: string, newString: string, replaceAll = false): Promise<EditResult> {
    const norm = normalizePath(filePath);
    logger.info('edit "{filePath}" (replaceAll={replaceAll}, env={env})', {
      filePath: norm,
      replaceAll,
      env: this.environmentName,
    });

    const file = this.fileCache.get(norm);
    if (!file) return { error: `File '${filePath}' not found` };

    const occurrences = (file.content.match(new RegExp(escapeRegExp(oldString), 'g')) ?? []).length;
    if (occurrences === 0) return { error: `Pattern not found in '${filePath}'` };
    if (occurrences > 1 && !replaceAll) {
      return { error: `Multiple occurrences in '${filePath}'; set replaceAll=true` };
    }

    const updated = replaceAll
      ? file.content.replaceAll(oldString, newString)
      : file.content.replace(oldString, newString);

    await this.write(norm, updated);
    return { path: norm, occurrences: replaceAll ? occurrences : 1, filesUpdate: null };
  }

  async ls(dirPath: string): Promise<LsResult> {
    const dir = normalizeDir(dirPath);
    const childFiles: FileInfo[] = [];
    const childDirs = new Set<string>();

    for (const [fp, entry] of this.fileCache.entries()) {
      if (dir === '/') {
        const tail = fp.startsWith('/') ? fp.slice(1) : fp;
        if (tail.includes('/')) {
          const seg = tail.split('/')[0];
          if (seg) childDirs.add(`/${seg}`);
        } else {
          childFiles.push(this.toInfo(fp, entry));
        }
      } else if (fp.startsWith(dir + '/')) {
        const rest = fp.slice(dir.length + 1);
        if (rest.includes('/')) {
          const seg = rest.split('/')[0];
          if (seg) childDirs.add(`${dir}/${seg}`);
        } else {
          childFiles.push(this.toInfo(fp, entry));
        }
      }
    }

    const dirs: FileInfo[] = Array.from(childDirs)
      .sort()
      .map((p) => ({ path: p + '/', is_dir: true }));

    return { files: [...dirs, ...childFiles.sort((a, b) => a.path.localeCompare(b.path))] };
  }

  async glob(pattern: string, path = '/'): Promise<GlobResult> {
    const isRecursive = pattern.includes('**');
    const entries: FileInfo[] = isRecursive
      ? Array.from(this.fileCache.entries()).map(([fp, d]) => this.toInfo(fp, d))
      : (await this.ls(path)).files ?? [];
    const re = compileGlob(pattern);
    return { files: entries.filter((f) => re.test(f.path.replace(/\/$/, ''))) };
  }

  async grep(pattern: string, _path: string | null = null, globFilter: string | null = null): Promise<GrepResult> {
    const matches: GrepMatch[] = [];
    const globRe = globFilter ? compileGlob(globFilter) : null;
    let searchRe: RegExp;
    try {
      searchRe = new RegExp(pattern, 'g');
    } catch {
      searchRe = new RegExp(escapeRegExp(pattern), 'g');
    }
    const scopePrefix = _path ? normalizePath(_path).replace(/\/$/, '') : null;

    for (const [fp, data] of this.fileCache.entries()) {
      if (scopePrefix && !fp.startsWith(scopePrefix + '/') && fp !== scopePrefix) continue;
      if (globRe && !globRe.test(fp.replace(/\/$/, ''))) continue;
      data.content.split('\n').forEach((text, i) => {
        searchRe.lastIndex = 0;
        if (searchRe.test(text)) matches.push({ path: fp, line: i + 1, text });
      });
    }
    return { matches };
  }

  async softDeleteSkill(skillName: string): Promise<{ ok: true } | { ok: false; error: string }> {
    logger.info('softDeleteSkill "{skillName}" (env={env})', { skillName, env: this.environmentName });

    const prefix = `/${skillName}/`;
    for (const [fp] of this.fileCache.entries()) {
      if (fp.startsWith(prefix)) {
        this.fileCache.delete(fp);
      }
    }

    return { ok: true };
  }

  // ── Branch mode: get current files for snapshot ───────────────────────────

  getFiles(): Record<string, string> {
    const files: Record<string, string> = {};
    for (const [path, entry] of this.fileCache.entries()) {
      files[path] = entry.content;
    }
    return files;
  }

  // ── Write implementation ──────────────────────────────────────────────────

  private async updateCache(norm: string, content: string): Promise<void> {
    const existing = this.fileCache.get(norm);
    const now = new Date();
    this.fileCache.set(norm, {
      content,
      mimeType: inferMimeType(norm),
      createdAt: existing?.createdAt ?? now.toISOString(),
      updatedAt: now.toISOString(),
    });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private toInfo(fp: string, entry: SkillFileCacheEntry): FileInfo {
    return {
      path: fp,
      is_dir: false,
      size: Buffer.byteLength(entry.content, 'utf8'),
      modified_at: entry.updatedAt,
    };
  }
}
