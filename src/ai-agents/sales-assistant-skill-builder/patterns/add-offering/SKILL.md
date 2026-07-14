---
name: add-offering
description: Add a new service or product to the offerings catalog. Use when the user wants to add a new offering with name, price, category, and optional duration/addons.
---

# Add Offering

## Steps

### 1. Read current state
- Read `/offerings/reference.md` to see existing offerings
- Check if the offering already exists (avoid duplicates)

### 2. Edit reference file
Edit `/offerings/reference.md` to add the new offering following the template structure. Each offering should include:
- Name
- Price (with currency)
- Category
- Duration (if applicable)
- Available add-ons (if applicable)
- Description

### 3. Version and cascade
After editing the reference:
1. Determine semver bump: **MINOR** (new offering added)
2. Call `update_skill_version({ skillName: "offerings", version: "X.Y.Z", dependencies: {} })`
3. Check returned stale skills list
4. If stale skills exist, write code interpreter code to regenerate them:

```javascript
// Read updated reference
const ref = await tools.readSkillFile({ filePath: "/offerings/reference.md" });

// Generate offerings schema
const schema = await tools.generateOfferingsSchema({ factsAboutBusiness: ref });
await tools.writeSkillFile({ filePath: "/offerings/schema/schema.json", content: schema });

// Check cascade
const stale = await tools.detectStaleSkills({ changedSkill: "offerings", newVersion: "NEW_VERSION" });

// Regenerate stale skills in dependency order
for (const skill of stale) {
  // Read dependencies, generate code, write output
}

// Mark clean and validate
await tools.markSkillsClean({ skillNames: ["offerings", ...stale] });
const status = await tools.validateCommit();
status;
```

### 4. Validate and commit
- Call `validate_commit()` to check readiness
- Show diff to user
- Ask "Ready to commit?"
- User confirms → seal staging area into generation
