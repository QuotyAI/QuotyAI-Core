/**
 * Human-readable progress labels for skill-builder subagent tools.
 * Used when streaming progress events to the UI during cascade regeneration.
 */

const TOOL_PROGRESS_LABELS: Record<string, string> = {
  read_skill_file: 'Reading skill files',
  write_resource: 'Writing generated resource',
  generate_offerings_schema: 'Generating offerings schema',
  generate_order_schema: 'Generating order schema',
  generate_pricing_formula: 'Generating pricing formula',
  generate_scheduling_function: 'Generating scheduling function',
  generate_validation_function: 'Generating validation function',
  generate_router_function: 'Generating router function',
  generate_callback_function: 'Generating callback function',
  generate_condition_function: 'Generating condition function',
  generate_instruction_tool: 'Generating instruction tool',
  get_skill_status: 'Checking skill status',
  mark_skills_clean: 'Marking skills clean',
  grade_cascade: 'Validating cascade',
  eval: 'Running code interpreter',
  update_kb: 'Updating knowledge base',
  commit_changes: 'Committing changes',
  ask_user: 'Waiting for user input',
  task: 'Delegating to subagent',
};

export function humanizeToolProgress(
  toolName: string,
  input?: Record<string, unknown> | null,
): string | null {
  const base = TOOL_PROGRESS_LABELS[toolName];
  if (!base) {
    // Still surface unknown tools with a readable default
    if (!toolName || toolName.startsWith('_')) return null;
    return `Running ${toolName.replace(/_/g, ' ')}`;
  }

  if (toolName === 'write_resource' && input?.filePath) {
    return `Writing ${String(input.filePath)}`;
  }
  if (toolName === 'read_skill_file' && input?.filePath) {
    return `Reading ${String(input.filePath)}`;
  }
  if (toolName === 'mark_skills_clean' && Array.isArray(input?.skillNames)) {
    return `Marked clean: ${(input.skillNames as string[]).join(', ')}`;
  }
  if (toolName === 'update_kb' && input?.filePath) {
    return `Updating ${String(input.filePath)}`;
  }

  return base;
}

export function isCodegenProgressTool(toolName: string): boolean {
  return toolName in TOOL_PROGRESS_LABELS || toolName === 'eval';
}
