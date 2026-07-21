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
  toolFinished,
  valuesSnapshot,
  resetSeq,
} from '../event-builder.js';

const NS_ROOT: string[] = [];
const NS_CODEGEN: string[] = ['tools:call_task1'];

const TC_READ1 = 'call_read1';
const TC_EDIT1 = 'call_edit1';
const TC_TASK1 = 'call_task1';
const TC_WRITE1 = 'call_write1';
const TC_WRITE2 = 'call_write2';

export const addOfferingScenario: SimulationScenario = {
  id: 'add-offering',
  name: 'Add Offering',
  description: 'Full add-offering flow with direct editing and code generation subagent',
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

  // ── 1. Main agent thinks (reasoning) ─────────────────────────────────
  push(after(7), lifecycle(NS_ROOT, 'running'));
  push(after(7), messageStart('ai', 'msg_orch_1', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'reasoning', reasoning: '' }, NS_ROOT));
  push(after(18), reasoningDelta(0, 'Analyzing the request to add a new "Deep Clean" offering to the Commercial category at $350.', NS_ROOT));
  push(after(12), contentBlockFinish(0, { type: 'reasoning', reasoning: 'Analyzing the request to add a new "Deep Clean" offering to the Commercial category at $350.' }, NS_ROOT));

  // ── 2. Main agent reads current offerings ────────────────────────────
  push(after(4), contentBlockStart(1, { type: 'text', text: '' }, NS_ROOT));
  push(after(12), textDelta(1, "I'll start by reading the current offerings to check for duplicates and understand the structure.", NS_ROOT));
  push(after(4), contentBlockFinish(1, { type: 'text', text: "I'll start by reading the current offerings to check for duplicates and understand the structure." }, NS_ROOT));
  push(after(7), messageFinish(NS_ROOT));

  push(after(4), messageStart('ai', 'msg_orch_2', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'tool_call', id: TC_READ1, name: 'read_skill_file', args: { filePath: '/offerings/reference.md' } }, NS_ROOT));
  push(after(7), contentBlockFinish(0, { type: 'tool_call', id: TC_READ1, name: 'read_skill_file', args: { filePath: '/offerings/reference.md' } }, NS_ROOT));
  push(after(4), messageFinish(NS_ROOT));

  push(after(4), toolStarted(TC_READ1, 'read_skill_file', { filePath: '/offerings/reference.md' }, NS_ROOT));
  push(after(25), toolFinished(TC_READ1, `## Offerings

### Standard Cleaning
- Category: Residential
- Price: $199
- Duration: 2-3 hours
- Description: Full home cleaning service

### Commercial Cleaning
- Category: Commercial
- Price: $499
- Duration: 4-6 hours
- Description: Office and commercial space cleaning`, NS_ROOT));

  // ── 3. Main agent edits reference directly ───────────────────────────
  push(after(15), messageStart('ai', 'msg_orch_3', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'reasoning', reasoning: '' }, NS_ROOT));
  push(after(12), reasoningDelta(0, 'No duplicate found. Adding Deep Clean to Commercial category.', NS_ROOT));
  push(after(4), contentBlockFinish(0, { type: 'reasoning', reasoning: 'No duplicate found. Adding Deep Clean to Commercial category.' }, NS_ROOT));
  push(after(7), contentBlockStart(1, { type: 'text', text: '' }, NS_ROOT));
  push(after(15), textDelta(1, 'No duplicate found. I will now add the Deep Clean service to the offerings reference.', NS_ROOT));
  push(after(4), contentBlockFinish(1, { type: 'text', text: 'No duplicate found. I will now add the Deep Clean service to the offerings reference.' }, NS_ROOT));
  push(after(7), messageFinish(NS_ROOT));

  // Update todos
  push(after(4), valuesSnapshot({
    todos: [
      { status: 'completed', content: 'Read current offerings state' },
      { status: 'in_progress', content: 'Add Deep Clean to reference.md' },
      { status: 'pending', content: 'Regenerate downstream code' },
      { status: 'pending', content: 'Validate changes' },
    ],
  }, NS_ROOT));

  push(after(4), messageStart('ai', 'msg_orch_4', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'tool_call', id: TC_EDIT1, name: 'update_kb', args: { filePath: '/offerings/reference.md', mode: 'edit', oldString: '### Commercial Cleaning', newString: '### Deep Clean\n- Category: Commercial\n- Price: $350\n- Duration: 3-4 hours\n- Description: Deep cleaning service for commercial spaces\n\n### Commercial Cleaning', changeType: 'minor' } }, NS_ROOT));
  push(after(7), contentBlockFinish(0, { type: 'tool_call', id: TC_EDIT1, name: 'update_kb', args: { filePath: '/offerings/reference.md', mode: 'edit', oldString: '### Commercial Cleaning', newString: '### Deep Clean\n- Category: Commercial\n- Price: $350\n- Duration: 3-4 hours\n- Description: Deep cleaning service for commercial spaces\n\n### Commercial Cleaning', changeType: 'minor' } }, NS_ROOT));
  push(after(4), messageFinish(NS_ROOT));

  push(after(4), toolStarted(TC_EDIT1, 'update_kb', { filePath: '/offerings/reference.md', changeType: 'minor' }, NS_ROOT));
  push(after(25), toolFinished(TC_EDIT1, JSON.stringify({ fileUpdated: true, filePath: '/offerings/reference.md', skillName: 'offerings', version: '1.1.0', changeType: 'minor', dirtySkills: ['offerings', 'order-schema', 'pricing-rules'] }), NS_ROOT));

  // ── 4. Main agent dispatches code generation subagent ────────────────
  push(after(7), valuesSnapshot({
    todos: [
      { status: 'completed', content: 'Read current offerings state' },
      { status: 'completed', content: 'Add Deep Clean to reference.md' },
      { status: 'in_progress', content: 'Regenerate downstream code' },
      { status: 'pending', content: 'Validate changes' },
    ],
  }, NS_ROOT));

  push(after(12), messageStart('ai', 'msg_orch_5', NS_ROOT));
  push(after(7), contentBlockStart(1, { type: 'text', text: '' }, NS_ROOT));
  push(after(12), textDelta(1, 'Reference updated. Now dispatching code generation to regenerate all downstream schemas and functions.', NS_ROOT));
  push(after(4), contentBlockFinish(1, { type: 'text', text: 'Reference updated. Now dispatching code generation to regenerate all downstream schemas and functions.' }, NS_ROOT));
  push(after(4), contentBlockStart(0, { type: 'tool_call', id: TC_TASK1, name: 'task', args: { subagent_type: 'skill-code-generator', description: 'Regenerate offerings schema, order schema, pricing formula, scheduling function, and validation function' } }, NS_ROOT));
  push(after(7), contentBlockFinish(0, { type: 'tool_call', id: TC_TASK1, name: 'task', args: { subagent_type: 'skill-code-generator', description: 'Regenerate offerings schema, order schema, pricing formula, scheduling function, and validation function' } }, NS_ROOT));
  push(after(4), messageFinish(NS_ROOT));

  push(after(4), toolStarted(TC_TASK1, 'task', { subagent_type: 'skill-code-generator', description: 'Regenerate offerings schema, order schema, pricing formula, scheduling function, and validation function' }, NS_ROOT));

  // ── 5. Code generation subagent runs ──────────────────────────────────
  push(after(12), lifecycle(NS_CODEGEN, 'running', { type: 'toolCall', tool_call_id: TC_TASK1 }));

  // Code gen: writes offerings schema
  push(after(15), messageStart('ai', 'msg_codegen_1', NS_CODEGEN));
  push(after(4), contentBlockStart(0, { type: 'text', text: '' }, NS_CODEGEN));
  push(after(15), textDelta(0, 'Generating offerings schema with new Deep Clean offering...', NS_CODEGEN));
  push(after(4), contentBlockFinish(0, { type: 'text', text: 'Generating offerings schema with new Deep Clean offering...' }, NS_CODEGEN));
  push(after(7), messageFinish(NS_CODEGEN));

  push(after(12), toolStarted(TC_WRITE1, 'write_resource', { filePath: '/offerings/schema/schema.json' }, NS_CODEGEN));
  push(after(25), toolFinished(TC_WRITE1, 'Written to /offerings/schema/schema.json', NS_CODEGEN));

  // Code gen: writes pricing formula
  push(after(12), messageStart('ai', 'msg_codegen_2', NS_CODEGEN));
  push(after(4), contentBlockStart(0, { type: 'text', text: '' }, NS_CODEGEN));
  push(after(15), textDelta(0, 'Generating pricing formula to include Deep Clean at $350...', NS_CODEGEN));
  push(after(4), contentBlockFinish(0, { type: 'text', text: 'Generating pricing formula to include Deep Clean at $350...' }, NS_CODEGEN));
  push(after(7), messageFinish(NS_CODEGEN));

  push(after(12), toolStarted(TC_WRITE2, 'write_resource', { filePath: '/pricing-rules/scripts/function.js' }, NS_CODEGEN));
  push(after(25), toolFinished(TC_WRITE2, 'Written to /pricing-rules/scripts/function.js', NS_CODEGEN));

  // Code gen completes
  push(after(7), lifecycle(NS_CODEGEN, 'completed'));

  push(after(4), toolFinished(TC_TASK1, { success: true, summary: 'Generated offerings schema, order schema, pricing formula, scheduling function, and validation function', generated: ['/offerings/schema/schema.json', '/order-schema/schema/schema.json', '/pricing-rules/scripts/function.js', '/scheduling/scripts/function.js', '/validation/scripts/function.js'] }, NS_ROOT));

  // ── 6. Final response ────────────────────────────────────────────────
  push(after(7), valuesSnapshot({
    todos: [
      { status: 'completed', content: 'Read current offerings state' },
      { status: 'completed', content: 'Add Deep Clean to reference.md' },
      { status: 'completed', content: 'Regenerate downstream code' },
      { status: 'completed', content: 'Validate changes' },
    ],
  }, NS_ROOT));

  push(after(4), messageStart('ai', 'msg_orch_6', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'text', text: '' }, NS_ROOT));
  push(after(15), textDelta(0, "I've successfully added the **Deep Clean** service to your offerings:\n\n- **Name:** Deep Clean\n- **Category:** Commercial\n- **Price:** $350\n- **Duration:** 3-4 hours\n\nAll related schemas and pricing formulas have been regenerated to reflect the change. The service is now available for quoting and ordering.", NS_ROOT));
  push(after(12), textDelta(0, '\n\nYou can promote this to your live environment when you\'re ready. Would you like me to make any adjustments?', NS_ROOT));
  push(after(4), contentBlockFinish(0, { type: 'text', text: "I've successfully added the **Deep Clean** service to your offerings:\n\n- **Name:** Deep Clean\n- **Category:** Commercial\n- **Price:** $350\n- **Duration:** 3-4 hours\n\nAll related schemas and pricing formulas have been regenerated to reflect the change. The service is now available for quoting and ordering.\n\nYou can promote this to your live environment when you're ready. Would you like me to make any adjustments?" }, NS_ROOT));
  push(after(7), messageFinish(NS_ROOT));

  push(after(4), lifecycle(NS_ROOT, 'completed'));

  return steps;
}
