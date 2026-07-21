/**
 * @deprecated Prefer tools from kb-tools.ts (main) and resource-tools.ts (codegen).
 * Re-exports kept for backward compatibility with external imports.
 */
export { buildSkillFileReadTool, buildUpdateKbTool } from './kb-tools.js';
export { buildWriteResourceTool } from './resource-tools.js';

// Legacy names — map to new tools where possible.
// buildSkillFileWriteTool / buildSkillFileEditTool / buildUpdateSkillTool are removed
// because unrestricted write/edit skipped versioning and path guards.
// Callers must use update_kb (main) or write_resource (codegen).
