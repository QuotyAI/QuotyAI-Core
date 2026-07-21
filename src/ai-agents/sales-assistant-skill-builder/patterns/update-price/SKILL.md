---
name: update-price
description: Update pricing for an existing service or product. Use when the user wants to change prices, add discounts, or modify pricing rules.
---

# Update Price

## Steps

### 1. Read current state
- Read `/pricing-rules/reference.md`
- Read `/offerings/reference.md` if offering names/prices live there too
- Identify what pricing change is needed

### 2. Edit knowledge docs
Update `/pricing-rules/reference.md` (and offerings reference if base prices live there) via `update_kb`.

```
update_kb({
  filePath: "/pricing-rules/reference.md",
  mode: "edit",
  oldString: "...",
  newString: "...",
  changeType: "minor"
})
```

### 3. Sync generated code
After all knowledge edits:
1. `get_skill_status`
2. `task` → `skill-code-generator` if dirty
3. Do not hand-write `function.js`

### 4. Validate and commit
- Confirm pricing coverage for affected offerings
- Subagent result `satisfied` → summarize → offer commit
