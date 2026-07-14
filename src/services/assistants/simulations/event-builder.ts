import type { Event, LifecycleData, LifecycleCause, MessagesData, ToolsData } from '@langchain/protocol';

let seqCounter = 0;

export function resetSeq(): void {
  seqCounter = 0;
}

function now(): number {
  return Date.now();
}

function eventId(): string {
  return crypto.randomUUID();
}

// ─── Lifecycle ────────────────────────────────────────────────────────────

export function lifecycle(
  namespace: string[],
  status: 'running' | 'completed' | 'failed',
  cause?: LifecycleCause,
  error?: string,
): Event {
  const data: LifecycleData = { event: status };
  if (cause) data.cause = cause;
  if (error) data.error = error;
  return {
    type: 'event',
    event_id: eventId(),
    seq: ++seqCounter,
    method: 'lifecycle',
    params: { namespace, timestamp: now(), data },
  };
}

// ─── Messages ─────────────────────────────────────────────────────────────

export function messageStart(
  role: 'ai' | 'human' | 'system',
  id: string,
  namespace: string[] = [],
): Event {
  return {
    type: 'event',
    event_id: eventId(),
    seq: ++seqCounter,
    method: 'messages',
    params: {
      namespace,
      timestamp: now(),
      data: { event: 'message-start', role, id } as MessagesData,
    },
  };
}

export function contentBlockStart(
  index: number,
  content: Record<string, unknown>,
  namespace: string[] = [],
): Event {
  return {
    type: 'event',
    event_id: eventId(),
    seq: ++seqCounter,
    method: 'messages',
    params: {
      namespace,
      timestamp: now(),
      data: { event: 'content-block-start', index, content } as MessagesData,
    },
  };
}

export function reasoningDelta(
  index: number,
  reasoning: string,
  namespace: string[] = [],
): Event {
  return {
    type: 'event',
    event_id: eventId(),
    seq: ++seqCounter,
    method: 'messages',
    params: {
      namespace,
      timestamp: now(),
      data: {
        event: 'content-block-delta',
        index,
        delta: { type: 'reasoning-delta', reasoning },
      } as MessagesData,
    },
  };
}

export function textDelta(
  index: number,
  text: string,
  namespace: string[] = [],
): Event {
  return {
    type: 'event',
    event_id: eventId(),
    seq: ++seqCounter,
    method: 'messages',
    params: {
      namespace,
      timestamp: now(),
      data: {
        event: 'content-block-delta',
        index,
        delta: { type: 'text-delta', text },
      } as MessagesData,
    },
  };
}

export function contentBlockFinish(
  index: number,
  content: Record<string, unknown>,
  namespace: string[] = [],
): Event {
  return {
    type: 'event',
    event_id: eventId(),
    seq: ++seqCounter,
    method: 'messages',
    params: {
      namespace,
      timestamp: now(),
      data: { event: 'content-block-finish', index, content } as MessagesData,
    },
  };
}

export function messageFinish(namespace: string[] = []): Event {
  return {
    type: 'event',
    event_id: eventId(),
    seq: ++seqCounter,
    method: 'messages',
    params: {
      namespace,
      timestamp: now(),
      data: { event: 'message-finish' } as MessagesData,
    },
  };
}

// ─── Tool Calls ───────────────────────────────────────────────────────────

export function toolStarted(
  toolCallId: string,
  toolName: string,
  input: Record<string, unknown> | undefined,
  namespace: string[] = [],
): Event {
  return {
    type: 'event',
    event_id: eventId(),
    seq: ++seqCounter,
    method: 'tools',
    params: {
      namespace,
      timestamp: now(),
      data: {
        event: 'tool-started',
        tool_call_id: toolCallId,
        tool_name: toolName,
        input,
      } as ToolsData,
    },
  };
}

export function toolFinished(
  toolCallId: string,
  output: unknown,
  namespace: string[] = [],
): Event {
  return {
    type: 'event',
    event_id: eventId(),
    seq: ++seqCounter,
    method: 'tools',
    params: {
      namespace,
      timestamp: now(),
      data: {
        event: 'tool-finished',
        tool_call_id: toolCallId,
        output,
      } as ToolsData,
    },
  };
}

export function toolError(
  toolCallId: string,
  message: string,
  code?: string,
  namespace: string[] = [],
): Event {
  return {
    type: 'event',
    event_id: eventId(),
    seq: ++seqCounter,
    method: 'tools',
    params: {
      namespace,
      timestamp: now(),
      data: {
        event: 'tool-error',
        tool_call_id: toolCallId,
        message,
        ...(code !== undefined ? { code } : {}),
      } as ToolsData,
    },
  };
}

// ─── Input (interrupts / HITL) ───────────────────────────────────────────

export interface ActionRequest {
  name: string;
  args: Record<string, unknown>;
  allowedDecisions: string[];
}

export interface ReviewConfig {
  actionName: string;
  allowedDecisions: string[];
}

export function inputRequested(
  interruptId: string,
  actionRequests: ActionRequest[],
  reviewConfigs: ReviewConfig[],
  namespace: string[] = [],
): Event {
  return {
    type: 'event',
    event_id: eventId(),
    seq: ++seqCounter,
    method: 'input.requested',
    params: {
      namespace,
      timestamp: now(),
      data: {
        interrupt_id: interruptId,
        payload: { actionRequests, reviewConfigs },
      },
    },
  };
}

// ─── Values (state snapshots) ─────────────────────────────────────────────

export function valuesSnapshot(
  data: Record<string, unknown>,
  namespace: string[] = [],
): Event {
  return {
    type: 'event',
    event_id: eventId(),
    seq: ++seqCounter,
    method: 'values',
    params: { namespace, timestamp: now(), data },
  };
}
