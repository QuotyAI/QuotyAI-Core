import { type SimulationScenario, type SimulationStep } from '../types.js';
import {
  lifecycle,
  messageStart,
  contentBlockStart,
  contentBlockFinish,
  reasoningDelta,
  textDelta,
  messageFinish,
  toolStarted,
  toolError,
  resetSeq,
} from '../event-builder.js';

const NS_ROOT: string[] = [];
const NS_SUB_RATE: string[] = ['tools:call_sub1'];

const TC_READ = 'call_read1';
const TC_SUB1 = 'call_sub1';

export const errorAndExceptionsScenario: SimulationScenario = {
  id: 'error-and-exceptions',
  name: 'Error & Exceptions',
  description: 'Tool error followed by subagent failure — execution pauses on first subagent error, user can retry',
  steps: createSteps(),
};

function delay(ms: number): number {
  const jitter = ms * 0.3 * (Math.random() * 2 - 1);
  return Math.round(Math.max(1, ms + jitter));
}

function createSteps(): SimulationStep[] {
  resetSeq();
  const steps: SimulationStep[] = [];
  let t = 0;

  const after = (ms: number): number => { t += delay(ms); return t; };
  const push = (delayMs: number, event: any) => steps.push({ delayMs, event });

  // ════════════════════════════════════════════════════════════════════════════
  // Phase 1: Tool Error — file not found
  // ════════════════════════════════════════════════════════════════════════════

  push(after(7), lifecycle(NS_ROOT, 'running'));
  push(after(7), messageStart('ai', 'msg_err_1', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'reasoning', reasoning: '' }, NS_ROOT));
  push(after(20), reasoningDelta(0, 'The user wants me to add a "Deep Clean" offering. I need to read the current offerings file first.', NS_ROOT));
  push(after(12), contentBlockFinish(0, { type: 'reasoning', reasoning: 'The user wants me to add a "Deep Clean" offering. I need to read the current offerings file first.' }, NS_ROOT));
  push(after(4), contentBlockStart(1, { type: 'text', text: '' }, NS_ROOT));
  push(after(15), textDelta(1, "I'll start by reading the current offerings reference to understand the structure.", NS_ROOT));
  push(after(4), contentBlockFinish(1, { type: 'text', text: "I'll start by reading the current offerings reference to understand the structure." }, NS_ROOT));
  push(after(7), messageFinish(NS_ROOT));

  // Tool call — read_skill_file
  push(after(4), messageStart('ai', 'msg_err_2', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'tool_call', id: TC_READ, name: 'read_skill_file', args: { filePath: '/offerings/reference.md' } }, NS_ROOT));
  push(after(7), contentBlockFinish(0, { type: 'tool_call', id: TC_READ, name: 'read_skill_file', args: { filePath: '/offerings/reference.md' } }, NS_ROOT));
  push(after(4), messageFinish(NS_ROOT));

  // Tool ERROR — file not found
  push(after(4), toolStarted(TC_READ, 'read_skill_file', { filePath: '/offerings/reference.md' }, NS_ROOT));
  push(after(12), toolError(TC_READ, 'File not found: /offerings/reference.md — the offerings directory may not have been initialized yet.', 'file_not_found', NS_ROOT));

  // Agent acknowledges the tool error
  push(after(12), messageStart('ai', 'msg_err_3', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'reasoning', reasoning: '' }, NS_ROOT));
  push(after(18), reasoningDelta(0, 'The offerings reference file is missing. It seems the initial setup was not completed. I will delegate to a subagent that can handle the initial setup.', NS_ROOT));
  push(after(4), contentBlockFinish(0, { type: 'reasoning', reasoning: 'The offerings reference file is missing. It seems the initial setup was not completed. I will delegate to a subagent that can handle the initial setup.' }, NS_ROOT));
  push(after(7), contentBlockStart(1, { type: 'text', text: '' }, NS_ROOT));
  push(after(15), textDelta(1, 'The offerings file could not be found. It may not have been initialized yet. Let me delegate to a setup specialist to create the initial structure.', NS_ROOT));
  push(after(4), contentBlockFinish(1, { type: 'text', text: 'The offerings file could not be found. It may not have been initialized yet. Let me delegate to a setup specialist to create the initial structure.' }, NS_ROOT));
  push(after(7), messageFinish(NS_ROOT));

  // ════════════════════════════════════════════════════════════════════════════
  // Phase 2: Subagent fails with LLM provider error (rate limited)
  // ════════════════════════════════════════════════════════════════════════════

  // Agent delegates to a subagent
  push(after(4), messageStart('ai', 'msg_err_4', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'tool_call', id: TC_SUB1, name: 'task', args: { subagent_type: 'setup-specialist', description: 'Initialize offerings directory and create reference.md with sample data' } }, NS_ROOT));
  push(after(7), contentBlockFinish(0, { type: 'tool_call', id: TC_SUB1, name: 'task', args: { subagent_type: 'setup-specialist', description: 'Initialize offerings directory and create reference.md with sample data' } }, NS_ROOT));
  push(after(4), messageFinish(NS_ROOT));

  push(after(4), toolStarted(TC_SUB1, 'task', { subagent_type: 'setup-specialist', description: 'Initialize offerings directory and create reference.md with sample data' }, NS_ROOT));

  // Subagent starts... then fails with rate limit error
  push(after(15), lifecycle(NS_SUB_RATE, 'running', { type: 'toolCall', tool_call_id: TC_SUB1 }));
  push(after(12), messageStart('ai', 'msg_sub1_1', NS_SUB_RATE));
  push(after(7), contentBlockStart(0, { type: 'text', text: '' }, NS_SUB_RATE));
  push(after(15), textDelta(0, 'Initializing offerings directory structure...', NS_SUB_RATE));
  push(after(4), contentBlockFinish(0, { type: 'text', text: 'Initializing offerings directory structure...' }, NS_SUB_RATE));
  push(after(7), messageFinish(NS_SUB_RATE));

  // Subagent CALLS an LLM and gets rate limited
  push(after(12), lifecycle(NS_SUB_RATE, 'failed', undefined, '[PROVIDER_ERROR:rate_limited] OpenAI: 429 Too Many Requests — You have exceeded your API rate limit. Please wait and retry your request.'));

  // Subagent task fails — emit tool-error so the SDK populates
  // SubagentDiscoverySnapshot.error and sets status="error".
  // pumpStream detects this and immediately pauses execution by
  // emitting root lifecycle:failed with the classified error.
  push(after(7), toolError(TC_SUB1, 'Subagent failed: rate limited by LLM provider', 'rate_limited', NS_ROOT));

  return steps;
}
