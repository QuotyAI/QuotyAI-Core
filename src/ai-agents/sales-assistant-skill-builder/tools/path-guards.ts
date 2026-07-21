/**
 * Path allowlists for skill filesystem tools.
 * Enforce at the tool boundary — do not rely on prompts alone.
 */

/** Normalize to absolute POSIX-style path with leading slash. */
export function normalizeSkillPath(filePath: string): string {
  const clean = filePath.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/\/+$/, '');
  if (!clean || clean === '/') return '/';
  return clean.startsWith('/') ? clean : `/${clean}`;
}

/**
 * Knowledge-base documents owned by the main agent / business owner.
 * Examples: /offerings/skill.md, /pricing-rules/reference.md
 */
export function isKbDocPath(filePath: string): boolean {
  const p = normalizeSkillPath(filePath);
  return /^\/[^/]+\/(skill\.md|reference\.md)$/i.test(p);
}

/**
 * Generated / derived resources owned by the codegen subagent.
 * Examples: /offerings/schema/schema.json, /pricing-rules/scripts/function.js
 */
export function isResourcePath(filePath: string): boolean {
  const p = normalizeSkillPath(filePath);
  return /^\/[^/]+\/(schema|scripts|tools|config)\//i.test(p);
}

/** Extract skill folder name from a virtual path (e.g. /offerings/reference.md → offerings). */
export function skillNameFromPath(filePath: string): string | null {
  const p = normalizeSkillPath(filePath);
  const m = p.match(/^\/([^/]+)\//);
  return m?.[1] ?? null;
}

export const KB_DOC_PATH_HINT = 'Only skill.md and reference.md may be written by the main agent (e.g. /offerings/reference.md).';
export const RESOURCE_PATH_HINT = 'Only resource paths may be written by codegen (schema/, scripts/, tools/, config/ under a skill).';
