import { z } from 'zod';
import { TodoStatusSchema } from '../enums.schema.js';

// ─── Thread Health ────────────────────────────────────────────────────────────

/**
 * Response schema for `GET /threads/:threadId/health`.
 * Used by the frontend healthcheck to determine if a thread/run is still alive.
 */
export const ThreadStatusResponseSchema = z.object({
  exists: z.boolean().describe('Whether the thread exists in memory'),
  hasActiveRun: z.boolean().describe('Whether the thread has an active agent run'),
  isPaused: z.boolean().describe('Whether the thread was paused by the user'),
  threadId: z.string().describe('Thread identifier'),
}).meta({ ref: 'ThreadStatusResponse' });

export type ThreadStatusResponse = z.infer<typeof ThreadStatusResponseSchema>;

// ─── Thread List ──────────────────────────────────────────────────────────────

/**
 * Single thread metadata item returned in thread list responses.
 */
export const ThreadListItemSchema = z.object({
  threadId: z.string().describe('Thread identifier'),
  turnCount: z.number().optional().describe('Number of checkpoint turns in the thread'),
  name: z.string().optional().describe('Thread name derived from the first user message (max 100 chars)'),
  firstMessageAt: z.string().optional().describe('ISO-8601 timestamp of the first message'),
  lastMessageAt: z.string().optional().describe('ISO-8601 timestamp of the most recent message'),
}).meta({ ref: 'ThreadListItem' });

export type ThreadListItem = z.infer<typeof ThreadListItemSchema>;

/**
 * Response schema for `GET /threads`.
 * Returns a list of thread metadata for a business entity.
 */
export const ThreadListResponseSchema = z.array(ThreadListItemSchema).meta({
  ref: 'ThreadListResponse',
  description: 'List of threads for the business entity',
});

export type ThreadListResponse = z.infer<typeof ThreadListResponseSchema>;

// ─── Agent Todo Items ─────────────────────────────────────────────────────────

/**
 * Status of a todo item in the agent's task list.
 */

/**
 * A single todo/task item produced by the agent.
 * Mirrors the `TodoSchema` from the `langchain` package's `todoListMiddleware`.
 */
export const TodoSchema = z.object({
  content: z.string().describe('Description of the todo item'),
  status: TodoStatusSchema,
}).meta({ ref: 'Todo' });

export type Todo = z.infer<typeof TodoSchema>;

// ─── Agent State Values ───────────────────────────────────────────────────────

/**
 * Known keys in the agent's channel values.
 * Used to type `GetThreadStateResult.values` and protocol `values` events.
 * Uses `.passthrough()` to allow additional arbitrary keys from the agent graph.
 */
export const AgentStateValuesSchema = z.object({
  plan: z.string().optional().describe('Agent plan text describing the current strategy'),
  todos: z.array(TodoSchema).optional().describe('Agent todo/task list'),
}).passthrough().meta({ ref: 'AgentStateValues' });

export type AgentStateValues = z.infer<typeof AgentStateValuesSchema>;

// ─── HITL (Human-in-the-Loop) ────────────────────────────────────────────────

/**
 * A single action request within an interrupt payload.
 * Sent via `input.requested` protocol events during HITL flows.
 */
export const ActionRequestSchema = z.object({
  name: z.string().describe('Name of the action being requested'),
  args: z.record(z.string(), z.unknown()).describe('Arguments for the action'),
  allowedDecisions: z.array(z.string()).describe('Available decisions (e.g. approve, reject, edit)'),
}).meta({ ref: 'ActionRequest' });

export type ActionRequest = z.infer<typeof ActionRequestSchema>;

/**
 * Review configuration for an interrupt action.
 */
export const ReviewConfigSchema = z.object({
  actionName: z.string().describe('Name of the action being reviewed'),
  allowedDecisions: z.array(z.string()).describe('Decisions allowed for this review'),
}).meta({ ref: 'ReviewConfig' });

export type ReviewConfig = z.infer<typeof ReviewConfigSchema>;

/**
 * Interrupt payload sent via `input.requested` protocol events.
 * Contains action requests and review configurations for HITL flows.
 */
export const InterruptPayloadSchema = z.object({
  actionRequests: z.array(ActionRequestSchema).describe('Actions requiring human decision'),
  reviewConfigs: z.array(ReviewConfigSchema).describe('Review configurations for each action'),
}).meta({ ref: 'InterruptPayload' });

export type InterruptPayload = z.infer<typeof InterruptPayloadSchema>;

// ─── Thread State ─────────────────────────────────────────────────────────────

/**
 * Checkpoint object within thread state and history responses.
 */
export const ThreadCheckpointSchema = z.object({
  id: z.string().optional().describe('Checkpoint ID'),
  thread_id: z.string().optional().describe('Thread ID this checkpoint belongs to'),
  checkpoint_ns: z.string().optional().describe('Checkpoint namespace'),
  checkpoint_id: z.string().optional().describe('Checkpoint ID within the namespace'),
  parent_config: z.object({
    configurable: z.object({
      thread_id: z.string(),
      checkpoint_id: z.string().optional(),
    }),
  }).optional().describe('Configuration pointing to the parent checkpoint'),
}).meta({ ref: 'ThreadCheckpoint' });

export type ThreadCheckpoint = z.infer<typeof ThreadCheckpointSchema>;

/**
 * Response schema for `GET /threads/:threadId/state`.
 * Returns the current channel values and checkpoint for hydration.
 */
export const GetThreadStateResultSchema = z.object({
  values: AgentStateValuesSchema.describe('Channel values at the current checkpoint'),
  checkpoint: z.object({
    id: z.string().optional().describe('Checkpoint ID'),
    parentId: z.string().optional().describe('Parent checkpoint ID'),
    step: z.number().optional().describe('Step number within the thread'),
    source: z.string().optional().describe('Source that produced this checkpoint'),
  }).describe('Current checkpoint metadata'),
  interrupt: InterruptPayloadSchema.optional().describe('Active HITL interrupt, if the thread is paused at an approval step'),
}).meta({ ref: 'GetThreadStateResult' });

export type GetThreadStateResult = z.infer<typeof GetThreadStateResultSchema>;

// ─── Thread History ───────────────────────────────────────────────────────────

/**
 * Single checkpoint history entry.
 */
export const ThreadHistoryItemSchema = z.object({
  values: AgentStateValuesSchema.describe('Channel values at this checkpoint'),
  checkpoint: ThreadCheckpointSchema,
  metadata: z.record(z.string(), z.unknown()).describe('Checkpoint metadata'),
}).meta({ ref: 'ThreadHistoryItem' });

export type ThreadHistoryItem = z.infer<typeof ThreadHistoryItemSchema>;

/**
 * Response schema for `POST /threads/:threadId/history`.
 * Returns checkpoint history for SDK subagent discovery.
 */
export const ThreadHistoryResponseSchema = z.array(ThreadHistoryItemSchema).meta({
  ref: 'ThreadHistoryResponse',
  description: 'Checkpoint history entries, newest first',
});

export type ThreadHistoryResponse = z.infer<typeof ThreadHistoryResponseSchema>;

// ─── File Processing ──────────────────────────────────────────────────────────

/**
 * Image URL content block for agent messages.
 */
export const ImageUrlContentBlockSchema = z.object({
  type: z.literal('image_url').describe('Content block type'),
  image_url: z.object({
    url: z.string().describe('Image URL or base64 data URI (data:image/...)'),
  }).describe('Image URL payload'),
}).meta({ ref: 'ImageUrlContentBlock' });

export type ImageUrlContentBlock = z.infer<typeof ImageUrlContentBlockSchema>;

/**
 * Text content block for agent messages.
 */
export const TextContentBlockSchema = z.object({
  type: z.literal('text').describe('Content block type'),
  text: z.string().describe('Text content'),
}).meta({ ref: 'TextContentBlock' });

export type TextContentBlock = z.infer<typeof TextContentBlockSchema>;

/**
 * Union of all content block types supported by the agent protocol.
 * Discriminated on the `type` field.
 */
export const AgentContentBlockSchema = z.discriminatedUnion('type', [
  ImageUrlContentBlockSchema,
  TextContentBlockSchema,
]).meta({ ref: 'AgentContentBlock', description: 'Content block for agent messages (image or text)' });

export type AgentContentBlock = z.infer<typeof AgentContentBlockSchema>;

/**
 * Response schema for `POST /files/process`.
 * Returns formatted content blocks ready for inclusion in a HumanMessage.
 */
export const ProcessFilesResponseSchema = z.object({
  contentBlocks: z.array(AgentContentBlockSchema).describe('Formatted content blocks for agent message'),
}).meta({ ref: 'ProcessFilesResponse' });

export type ProcessFilesResponse = z.infer<typeof ProcessFilesResponseSchema>;

// ─── Generic OK ───────────────────────────────────────────────────────────────

/**
 * Generic success response for mutation endpoints that return no data.
 * Used by DELETE /threads/:threadId and POST /threads/:threadId/pause.
 */
export const OkResponseSchema = z.object({
  ok: z.literal(true).describe('Operation succeeded'),
}).meta({ ref: 'OkResponse' });

export type OkResponse = z.infer<typeof OkResponseSchema>;
