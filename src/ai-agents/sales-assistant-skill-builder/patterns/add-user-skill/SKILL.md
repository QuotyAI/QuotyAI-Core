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
- Whether it needs a custom tool (function.js + tool.json)
- Whether it's conditional (shouldInclude function)

### 2. Create skill directory
Create the skill with appropriate files:
- `/[skill-name]/skill.md` — instructions + frontmatter (NO `locked_by`)
- `/[skill-name]/reference.md` — fact data (if needed)
- `/[skill-name]/scripts/function.js` — custom tool function (if needed)
- `/[skill-name]/tools/tool.json` — tool definition (if needed)
- `/[skill-name]/scripts/condition.js` — conditional inclusion (if needed)

### 3. Version
User skills don't participate in the locked skill dependency chain. No cascade needed.
- Call `update_skill_version({ skillName: "skill-name", version: "1.0.0", dependencies: {} })`

### 4. Generate code (if needed)
If the skill has a custom tool or condition function, use the code interpreter:

```javascript
const skillMd = await tools.readSkillFile({ filePath: "/skill-name/skill.md" });
const ref = await tools.readSkillFile({ filePath: "/skill-name/reference.md" });
const orderTs = await tools.readSkillFile({ filePath: "/order-schema/schema/schema.ts" });

// Generate tool function
const toolResult = await tools.generateInstructionTool({
  instructionContent: skillMd,
  factsAboutBusiness: ref,
  orderTsSchema: orderTs
});
const parsed = JSON.parse(toolResult);
await tools.writeSkillFile({ filePath: "/skill-name/scripts/function.js", content: parsed.code });
await tools.writeSkillFile({ filePath: "/skill-name/tools/tool.json", content: JSON.stringify({ name: parsed.name, description: parsed.description, inputSchema: parsed.jsonSchema }, null, 2) });

await tools.markSkillsClean({ skillNames: ["skill-name"] });
const status = await tools.validateCommit();
status;
```

### 5. Validate and commit
- Verify skill.md has valid frontmatter (name, description)
- If custom tool exists, verify function.js compiles
- If tool.json exists, verify it has name, description, and inputSchema
- Call `validate_commit()`
- Show diff to user, ask "Ready to commit?"
