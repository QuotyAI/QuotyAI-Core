import { z } from 'zod';

/**
 * Shared file validation constants and schemas.
 *
 * Used by:
 * - `ocr.schema.ts` (business entity attachments — persistent storage + OCR)
 * - `langchain-agent-protocol.routes.ts` (agent chat files — inline content blocks)
 */

// ─── MIME Type Lists ─────────────────────────────────────────────────────────

/** MIME types accepted by the agent chat file upload (images, PDFs, text). */
export const ALLOWED_AGENT_FILE_MIME_TYPES = [
  // Images
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  // Documents
  'application/pdf',
  // Text
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json',
] as const;

/**
 * MIME types accepted by the business entity attachment system.
 * Superset of agent file types — adds Word/Excel document formats.
 */
export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  ...ALLOWED_AGENT_FILE_MIME_TYPES,
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;

// ─── Size Limits ─────────────────────────────────────────────────────────────

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

// ─── File Classification ─────────────────────────────────────────────────────

export type FileCategory = 'image' | 'pdf' | 'text';

/**
 * Classify a file by its MIME type into one of three categories
 * used for content-block formatting.
 */
export function classifyFile(mimeType: string): FileCategory {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType === 'application/pdf') return 'pdf';
  return 'text';
}

// ─── Filename Sanitization ───────────────────────────────────────────────────

/**
 * Strip unsafe characters from a filename.
 * Mirrors the logic in `GcpStorageService.uploadFile`.
 */
export function sanitizeFilename(filename: string): string {
  return filename
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .substring(0, 255);
}

// ─── Zod Schemas ─────────────────────────────────────────────────────────────

/**
 * Schema for a single file sent to the agent chat `POST /files/process` endpoint.
 * `data` is base64-encoded file content.
 */
export const AgentFileSchema = z.object({
  filename: z.string().max(255).refine(
    (f) => !/[\\/:*?"<>|\x00-\x1f]/.test(f),
    'Filename contains invalid characters',
  ),
  mimeType: z.enum(ALLOWED_AGENT_FILE_MIME_TYPES as unknown as [string, ...string[]], {
    message: `MIME type not allowed. Allowed: ${ALLOWED_AGENT_FILE_MIME_TYPES.join(', ')}`,
  }),
  data: z
    .string()
    .refine(
      (d) => Buffer.from(d, 'base64').length <= MAX_FILE_SIZE_BYTES,
      `File exceeds ${MAX_FILE_SIZE_BYTES / (1024 * 1024)}MB limit`,
    )
    .describe('Base64-encoded file content'),
});

export type AgentFile = z.infer<typeof AgentFileSchema>;

/**
 * Schema for the `POST /files/process` request body.
 */
export const ProcessFilesRequestSchema = z.object({
  files: z.array(AgentFileSchema).min(1).max(10),
});

export type ProcessFilesRequest = z.infer<typeof ProcessFilesRequestSchema>;

// ─── Content Block Types ─────────────────────────────────────────────────────
// Content block schemas and types are defined in
// ./assistants/langchain-agent-protocol.schema.ts and exported via the barrel.
