import type { SkillFileEntry, SkillFileBackend, SkillFrontmatter, FileTreeEntry } from './types.js';

export function buildFileTreeString(files: SkillFileEntry[], frontmatterMap?: Map<string, SkillFrontmatter>): string {
  if (files.length === 0) return '(no files yet)';
  const paths = files.map((f) => f.path).sort();
  const lines: string[] = [];
  const dirs = new Set<string>();
  for (const p of paths) {
    const parts = p.split('/').filter(Boolean);
    for (let i = 1; i < parts.length; i++) {
      dirs.add('/' + parts.slice(0, i).join('/'));
    }
  }
  const sortedDirs = [...dirs].sort();
  const allEntries: FileTreeEntry[] = [...sortedDirs.map((d) => ({ path: d, isDir: true })), ...paths.map((p) => ({ path: p, isDir: false }))];
  allEntries.sort((a, b) => a.path.localeCompare(b.path));
  const depthMap = new Map<string, number>();
  for (const e of allEntries) {
    const depth = e.path.split('/').filter(Boolean).length - 1;
    depthMap.set(e.path, depth);
  }
  for (const e of allEntries) {
    const depth = depthMap.get(e.path) ?? 0;
    const indent = '  '.repeat(depth);
    const name = e.path.split('/').pop() ?? '';
    if (e.isDir) {
      let suffix = '';
      if (frontmatterMap) {
        const meta = frontmatterMap.get(e.path);
        if (meta) {
          if (meta.locked_by) {
            suffix = `  [locked: ${meta.locked_by}] ${meta.description ?? ''}`;
          } else {
            suffix = `  [user skill] ${meta.description ?? ''}`;
          }
        }
      }
      lines.push(`${indent}${name}/${suffix}`);
    } else {
      lines.push(`${indent}${name}`);
    }
  }
  return lines.join('\n');
}

export function extractFrontmatter(content: string): SkillFrontmatter | undefined {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return undefined;
  const yaml = match[1];
  const result: Record<string, string> = {};
  for (const line of yaml.split('\n')) {
    const m = line.match(/^(\w+):\s*(.+)$/);
    if (m) result[m[1]] = m[2].trim();
  }
  return result as SkillFrontmatter;
}

export async function buildSkillFrontmatterMap(
  backend: Pick<SkillFileBackend, 'read'>,
  files: SkillFileEntry[],
): Promise<Map<string, SkillFrontmatter>> {
  const map = new Map<string, SkillFrontmatter>();
  const skillMdFiles = files.filter((f) => f.path.endsWith('/skill.md'));
  await Promise.all(skillMdFiles.map(async (f) => {
    const dir = f.path.replace(/\/skill\.md$/, '');
    const result = await backend.read(f.path);
    if (!result.error && typeof result.content === 'string') {
      const meta = extractFrontmatter(result.content);
      if (meta) map.set(dir, meta);
    }
  }));
  return map;
}
