---
name: add-offering
description: Add a new service or product to the offerings catalog. Use when the user wants to add a new offering with name, price, category, and optional duration/addons.
---

# Add Offering

## Steps

### 1. Read current state
- Read `/offerings/reference.md` to see existing offerings
- Check if the offering already exists (avoid duplicates)

### 2. Edit knowledge doc
Use `update_kb` to edit `/offerings/reference.md` (mode: edit or write).
Each offering should include name, price, category, duration (if applicable), add-ons, description.

```
update_kb({
  filePath: "/offerings/reference.md",
  mode: "edit",
  oldString: "...",
  newString: "...",
  changeType: "minor"
})
```

Also update pricing facts if needed (`/pricing-rules/reference.md`, changeType: minor).

### 3. Sync generated code
After **all** planned knowledge edits for this turn:
1. `get_skill_status` — confirm dirty skills
2. Call `task` with subagent_type `skill-code-generator` and a description listing changed skills + dirty set
3. Do not hand-write schema.json or function.js

### 4. Validate and commit
- Confirm subagent result is `satisfied`
- Show summary to user
- Ask "Ready to commit?"
- User confirms → `commit_changes`
