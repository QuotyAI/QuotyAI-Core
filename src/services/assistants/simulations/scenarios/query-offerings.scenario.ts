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
  resetSeq,
} from '../event-builder.js';

const NS_ROOT: string[] = [];
const TC_READ = 'call_q_read1';

export const queryOfferingsScenario: SimulationScenario = {
  id: 'query-offerings',
  name: 'Query Offerings',
  description: 'Simple read-only query about current offerings',
  steps: createSteps(),
};

function delay(ms: number): number {
  const jitter = ms * 0.2 * (Math.random() * 2 - 1);
  return Math.round(Math.max(1, ms + jitter));
}

function createSteps(): SimulationStep[] {
  resetSeq();
  const steps: SimulationStep[] = [];
  let t = 0;

  const after = (ms: number): number => { t += delay(ms); return t; };
  const push = (delayMs: number, event: any) => steps.push({ delayMs, event });

  push(after(20), lifecycle(NS_ROOT, 'running'));

  // AI thinks
  push(after(20), messageStart('ai', 'msg_q1', NS_ROOT));
  push(after(20), contentBlockStart(0, { type: 'reasoning', reasoning: '' }, NS_ROOT));
  push(after(60), reasoningDelta(0, 'The user wants to know what services we offer. Let me check the current offerings reference file.', NS_ROOT));
  push(after(40), contentBlockFinish(0, { type: 'reasoning', reasoning: 'The user wants to know what services we offer. Let me check the current offerings reference file.' }, NS_ROOT));
  push(after(20), messageFinish(NS_ROOT));

  // AI calls read_skill_file
  push(after(30), messageStart('ai', 'msg_q2', NS_ROOT));
  push(after(20), contentBlockStart(0, { type: 'tool_call', id: TC_READ, name: 'read_skill_file', args: { filePath: '/offerings/reference.md' } }, NS_ROOT));
  push(after(20), contentBlockFinish(0, { type: 'tool_call', id: TC_READ, name: 'read_skill_file', args: { filePath: '/offerings/reference.md' } }, NS_ROOT));
  push(after(10), messageFinish(NS_ROOT));

  push(after(20), toolStarted(TC_READ, 'read_skill_file', { filePath: '/offerings/reference.md' }, NS_ROOT));
  push(after(60), toolFinished(TC_READ, `## Offerings

### Standard Cleaning
- Category: Residential
- Price: $199
- Duration: 2-3 hours

### Premium Cleaning
- Category: Residential
- Price: $349
- Duration: 4-5 hours

### Commercial Cleaning
- Category: Commercial
- Price: $499
- Duration: 4-6 hours`, NS_ROOT));

  // Final response
  push(after(50), messageStart('ai', 'msg_q3', NS_ROOT));
  push(after(30), contentBlockStart(0, { type: 'text', text: '' }, NS_ROOT));
  push(after(50), textDelta(0, 'Here are your current service offerings:\n\n### Residential\n1. **Standard Cleaning** — $199 (2-3 hours)\n2. **Premium Cleaning** — $349 (4-5 hours)\n\n### Commercial\n3. **Commercial Cleaning** — $499 (4-6 hours)\n\nWould you like to add a new offering, update pricing, or get more details about any of these services?', NS_ROOT));
  push(after(40), textDelta(0, '\n\n---\n*Total: 3 offerings across 2 categories*', NS_ROOT));
  push(after(30), contentBlockFinish(0, { type: 'text', text: 'Here are your current service offerings:\n\n### Residential\n1. **Standard Cleaning** — $199 (2-3 hours)\n2. **Premium Cleaning** — $349 (4-5 hours)\n\n### Commercial\n3. **Commercial Cleaning** — $499 (4-6 hours)\n\nWould you like to add a new offering, update pricing, or get more details about any of these services?\n\n---\n*Total: 3 offerings across 2 categories*' }, NS_ROOT));
  push(after(20), messageFinish(NS_ROOT));

  push(after(30), lifecycle(NS_ROOT, 'completed'));

  return steps;
}
