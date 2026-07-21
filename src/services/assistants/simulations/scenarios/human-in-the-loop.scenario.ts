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
  inputRequested,
  resetSeq,
} from '../event-builder.js';

const NS_ROOT: string[] = [];
const TC_READ1 = 'call_read1';
const TC_READ2 = 'call_read2';
const TC_DIFF = 'call_diff1';
const TC_PROMOTE = 'call_promote1';
const TC_VALIDATE = 'call_validate1';
const INTERRUPT_ID = 'int_approve_promotion';

export const humanInTheLoopScenario: SimulationScenario = {
  id: 'human-in-the-loop',
  name: 'Human-in-the-Loop',
  description: 'Agent proposes changes, pauses for approval, then executes on confirm',
  steps: createSteps(),
};

function delay(ms: number): number {
  const jitter = ms * 0.25 * (Math.random() * 2 - 1);
  return Math.round(Math.max(1, ms + jitter));
}

function createSteps(): SimulationStep[] {
  resetSeq();
  const steps: SimulationStep[] = [];
  let t = 0;

  const after = (ms: number): number => { t += delay(ms); return t; };
  const push = (delayMs: number, event: any, interrupt?: boolean) => steps.push({ delayMs, event, interrupt });

  // ════════════════════════════════════════════════════════════════════════════
  // Phase 1: Agent reads sandbox state and prepares promotion plan
  // ════════════════════════════════════════════════════════════════════════════

  // 1. Orchestrator starts
  push(after(7), lifecycle(NS_ROOT, 'running'));
  push(after(7), messageStart('ai', 'msg_orch_1', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'reasoning', reasoning: '' }, NS_ROOT));
  push(after(20), reasoningDelta(0, 'The user wants to promote sandbox changes to production. I need to read the current sandbox state, compare with production, and prepare a promotion plan.', NS_ROOT));
  push(after(12), contentBlockFinish(0, { type: 'reasoning', reasoning: 'The user wants to promote sandbox changes to production. I need to read the current sandbox state, compare with production, and prepare a promotion plan.' }, NS_ROOT));
  push(after(4), contentBlockStart(1, { type: 'text', text: '' }, NS_ROOT));
  push(after(12), textDelta(1, "I'll review the sandbox changes and prepare them for production promotion.", NS_ROOT));
  push(after(4), contentBlockFinish(1, { type: 'text', text: "I'll review the sandbox changes and prepare them for production promotion." }, NS_ROOT));
  push(after(7), messageFinish(NS_ROOT));

  // 2. Read sandbox offerings
  push(after(4), messageStart('ai', 'msg_orch_2', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'tool_call', id: TC_READ1, name: 'read_skill_file', args: { filePath: '/sandbox/offerings/reference.md' } }, NS_ROOT));
  push(after(7), contentBlockFinish(0, { type: 'tool_call', id: TC_READ1, name: 'read_skill_file', args: { filePath: '/sandbox/offerings/reference.md' } }, NS_ROOT));
  push(after(4), messageFinish(NS_ROOT));

  push(after(4), toolStarted(TC_READ1, 'read_skill_file', { filePath: '/sandbox/offerings/reference.md' }, NS_ROOT));
  push(after(30), toolFinished(TC_READ1, `## Offerings (Sandbox)

### Standard Cleaning
- Category: Residential
- Price: $199
- Duration: 2-3 hours

### Premium Cleaning
- Category: Residential
- Price: $349
- Duration: 4-5 hours

### Deep Clean
- Category: Commercial
- Price: $350
- Duration: 3-4 hours
- Status: NEW (not in production)

### Commercial Cleaning
- Category: Commercial
- Price: $499
- Duration: 4-6 hours`, NS_ROOT));

  // 3. Read production offerings
  push(after(4), toolStarted(TC_READ2, 'read_skill_file', { filePath: '/offerings/reference.md' }, NS_ROOT));
  push(after(25), toolFinished(TC_READ2, `## Offerings (Production)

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

  // 4. Run diff
  push(after(4), toolStarted(TC_DIFF, 'diff_skill_files', { leftPath: '/offerings/reference.md', rightPath: '/sandbox/offerings/reference.md' }, NS_ROOT));
  push(after(35), toolFinished(TC_DIFF, `--- production
+++ sandbox
@@ -10,4 +10,10 @@
 ### Commercial Cleaning
+- **Deep Clean** (NEW)
+  - Category: Commercial
+  - Price: $350
+  - Duration: 3-4 hours
+  - Description: Deep cleaning service for commercial spaces
+
 ### Commercial Cleaning
   - Price: $499`, NS_ROOT));

  // 5. Agent presents the promotion plan
  push(after(7), valuesSnapshot({
    plan: `## Promotion Plan: Sandbox → Production\n\n**Changes to apply:**\n1. Add "Deep Clean" offering to Commercial category ($350)\n2. Schema will be regenerated\n3. Pricing formula will be updated\n\n**Files affected:**\n- offerings/reference.md\n- offerings/schema/schema.json\n- pricing-rules/scripts/function.js`,
  }, NS_ROOT));

  push(after(7), messageStart('ai', 'msg_orch_3', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'text', text: '' }, NS_ROOT));
  push(after(20), textDelta(0, "Here's what will change when promoting to production:\n\n"));
  push(after(15), textDelta(0, "**New offering: Deep Clean** (Commercial, $350, 3-4 hours)\n\n"));
  push(after(12), textDelta(0, "This will update 3 files:\n- `offerings/reference.md` — add Deep Clean entry\n- `offerings/schema/schema.json` — regenerate schema\n- `pricing-rules/scripts/function.js` — update pricing formula\n\n"));
  push(after(10), textDelta(0, "Please approve to proceed with the promotion."));
  push(after(4), contentBlockFinish(0, { type: 'text', text: "Here's what will change when promoting to production:\n\n**New offering: Deep Clean** (Commercial, $350, 3-4 hours)\n\nThis will update 3 files:\n- `offerings/reference.md` — add Deep Clean entry\n- `offerings/schema/schema.json` — regenerate schema\n- `pricing-rules/scripts/function.js` — update pricing formula\n\nPlease approve to proceed with the promotion." }, NS_ROOT));
  push(after(7), messageFinish(NS_ROOT));

  // ════════════════════════════════════════════════════════════════════════════
  // Phase 2: INTERRUPT — wait for user approval
  // ════════════════════════════════════════════════════════════════════════════

  push(after(10), inputRequested(
    INTERRUPT_ID,
    [{ name: 'promote_to_production', args: { from: 'sandbox', to: 'production', offering: 'Deep Clean' }, allowedDecisions: ['approve', 'reject'] }],
    [{ actionName: 'promote_to_production', allowedDecisions: ['approve', 'reject'] }],
  ), true);

  // ════════════════════════════════════════════════════════════════════════════
  // Phase 3: Post-approval — execute promotion
  // ════════════════════════════════════════════════════════════════════════════

  // 6. Update todos
  push(after(7), valuesSnapshot({
    plan: `## Promotion Plan: Sandbox → Production\n\n**Changes to apply:**\n1. Add "Deep Clean" offering to Commercial category ($350)\n2. Schema will be regenerated\n3. Pricing formula will be updated\n\n**Status:** Approved — executing`,
    todos: [
      { status: 'completed', content: 'Review sandbox changes' },
      { status: 'in_progress', content: 'Apply offerings reference update' },
      { status: 'pending', content: 'Regenerate offerings schema' },
      { status: 'pending', content: 'Update pricing formula' },
      { status: 'pending', content: 'Validate production state' },
    ],
  }, NS_ROOT));

  // 7. Agent acknowledges approval and begins execution
  push(after(10), messageStart('ai', 'msg_orch_4', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'reasoning', reasoning: '' }, NS_ROOT));
  push(after(15), reasoningDelta(0, 'User approved the promotion. Proceeding to apply changes to production files.', NS_ROOT));
  push(after(4), contentBlockFinish(0, { type: 'reasoning', reasoning: 'User approved the promotion. Proceeding to apply changes to production files.' }, NS_ROOT));
  push(after(7), contentBlockStart(1, { type: 'text', text: '' }, NS_ROOT));
  push(after(12), textDelta(1, 'Promotion approved. Applying changes to production...', NS_ROOT));
  push(after(4), contentBlockFinish(1, { type: 'text', text: 'Promotion approved. Applying changes to production...' }, NS_ROOT));
  push(after(7), messageFinish(NS_ROOT));

  // 8. Write offerings reference
  push(after(4), toolStarted(TC_PROMOTE, 'update_kb', { filePath: '/offerings/reference.md', changeType: 'minor' }, NS_ROOT));
  push(after(40), toolFinished(TC_PROMOTE, { success: true, summary: 'Added Deep Clean to production offerings reference' }, NS_ROOT));

  // 9. Update todos — reference done, schema in progress
  push(after(7), valuesSnapshot({
    todos: [
      { status: 'completed', content: 'Review sandbox changes' },
      { status: 'completed', content: 'Apply offerings reference update' },
      { status: 'in_progress', content: 'Regenerate offerings schema' },
      { status: 'in_progress', content: 'Update pricing formula' },
      { status: 'pending', content: 'Validate production state' },
    ],
  }, NS_ROOT));

  // 10. Regenerate schema + pricing (parallel)
  push(after(12), messageStart('ai', 'msg_orch_5', NS_ROOT));
  push(after(4), contentBlockStart(0, { type: 'text', text: '' }, NS_ROOT));
  push(after(10), textDelta(0, 'Reference updated. Regenerating schema and pricing formula...', NS_ROOT));
  push(after(4), contentBlockFinish(0, { type: 'text', text: 'Reference updated. Regenerating schema and pricing formula...' }, NS_ROOT));
  push(after(7), messageFinish(NS_ROOT));

  // 11. Validate
  push(after(4), toolStarted(TC_VALIDATE, 'validate_skill_files', { paths: ['/offerings/reference.md', '/offerings/schema/schema.json', '/pricing-rules/scripts/function.js'] }, NS_ROOT));
  push(after(35), toolFinished(TC_VALIDATE, { success: true, errors: [], warnings: [] }, NS_ROOT));

  // 12. All done
  push(after(7), valuesSnapshot({
    plan: `## Promotion Plan: Sandbox → Production\n\n**Changes to apply:**\n1. Add "Deep Clean" offering to Commercial category ($350)\n2. Schema will be regenerated\n3. Pricing formula will be updated\n\n**Status:** Complete`,
    todos: [
      { status: 'completed', content: 'Review sandbox changes' },
      { status: 'completed', content: 'Apply offerings reference update' },
      { status: 'completed', content: 'Regenerate offerings schema' },
      { status: 'completed', content: 'Update pricing formula' },
      { status: 'completed', content: 'Validate production state' },
    ],
  }, NS_ROOT));

  // 13. Final response
  push(after(7), messageStart('ai', 'msg_orch_6', NS_ROOT));
  push(after(7), contentBlockStart(0, { type: 'text', text: '' }, NS_ROOT));
  push(after(20), textDelta(0, 'Promotion to production complete! Here\'s what was applied:\n\n'));
  push(after(15), textDelta(0, '- **Deep Clean** offering added to Commercial category\n'));
  push(after(10), textDelta(0, '- Schema regenerated with new offering\n'));
  push(after(10), textDelta(0, '- Pricing formula updated ($350)\n'));
  push(after(10), textDelta(0, '- All files validated successfully\n\n'));
  push(after(12), textDelta(0, 'The Deep Clean service is now live in production and available for quoting.'));
  push(after(4), contentBlockFinish(0, { type: 'text', text: "Promotion to production complete! Here's what was applied:\n\n- **Deep Clean** offering added to Commercial category\n- Schema regenerated with new offering\n- Pricing formula updated ($350)\n- All files validated successfully\n\nThe Deep Clean service is now live in production and available for quoting." }, NS_ROOT));
  push(after(7), messageFinish(NS_ROOT));

  push(after(4), lifecycle(NS_ROOT, 'completed'));

  return steps;
}
