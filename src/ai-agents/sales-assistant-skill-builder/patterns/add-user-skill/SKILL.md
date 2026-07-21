---
name: add-user-skill
description: Create a new user-defined skill. Use when the user wants to add a FAQ, loyalty program, seasonal promotion, or any custom skill.
---

# Add User Skill

## Steps

### 1. Understand the request
Determine:
- Skill name (kebab-case, e.g., `cancellation-policy`)
- Purpose and content
- Whether it needs a custom tool or condition function

### 2. Create knowledge docs
Use `update_kb` (mode: write) for:
- `/[skill-name]/skill.md` — instructions + frontmatter (NO `locked_by`)

```
update_kb({
  filePath: "/cancellation-policy/skill.md",
  mode: "write",
  content: "---\nname: cancellation-policy\ndescription: ...\n---\n\n# ...",
  changeType: "minor"
})
```

User skills do not use `reference.md`. User skills do not participate in the locked dependency chain, but still get versioned and marked dirty when code is needed.

### 3. Sync generated code (if needed)
If the skill needs `scripts/` or `tools/`:
1. `get_skill_status`
2. `task` → `skill-code-generator` describing the new skill and required artifacts
3. Do not hand-write function.js / tool.json / condition.js

If the skill is docs-only (FAQ-style), dirty resources may not apply — check status and skip codegen when clean.

### 4. Validate and commit
- Verify skill.md frontmatter (name, description)
- Summarize → offer `commit_changes`
