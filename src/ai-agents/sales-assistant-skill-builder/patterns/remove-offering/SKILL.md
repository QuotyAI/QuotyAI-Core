---
name: remove-offering
description: Remove a service or product from the offerings catalog. Use when the user wants to remove an existing offering.
---

# Remove Offering

## Steps

### 1. Read and verify
- Read `/offerings/reference.md` to confirm the offering exists
- Search for references across skill files (pricing, router, promotions)

### 2. Check for references
Before removing, check if the offering is referenced in:
- `/pricing-rules/reference.md`
- `/router/config/routeActions.json` (read-only for context)
- User skills (promotions, combos, etc.)

Report references to the user and ask if they should be updated too.

### 3. Edit knowledge docs
- Remove the offering from `/offerings/reference.md` via `update_kb` with `changeType: "major"`
- Update related reference.md files in the same turn if needed

### 4. Sync generated code
After all knowledge edits:
1. `get_skill_status`
2. `task` → `skill-code-generator` with dirty skills listed
3. Do not hand-write schemas/scripts

### 5. Validate and commit
- Verify no dangling references remain in knowledge docs
- Confirm subagent `satisfied`
- Show summary, ask "Ready to commit?"
