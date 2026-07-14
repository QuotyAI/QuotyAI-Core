---
name: remove-offering
description: Remove a service or product from the offerings catalog. Use when the user wants to remove an existing offering.
---

# Remove Offering

## Steps

### 1. Read and verify
- Read `/offerings/reference.md` to confirm the offering exists
- Use `grep` to find all references to the offering across skill files (pricing, router, promotions)

### 2. Check for references
Before removing, check if the offering is referenced in:
- `/pricing-rules/reference.md` — pricing rules for this offering
- `/router/config/routeActions.json` — routing config
- Any user skills (promotions, combos, etc.)

Report references to the user and ask if they should be updated too.

### 3. Edit reference
Remove the offering section from `/offerings/reference.md`

### 4. Version and cascade
After editing the reference:
1. Determine semver bump: **MAJOR** (breaking removal)
2. Call `update_skill_version({ skillName: "offerings", version: "X.Y.Z", dependencies: {} })`
3. Detect stale downstream skills
4. Write code interpreter code to regenerate in cascade order:

```javascript
// Generate offerings schema (without removed type)
const ref = await tools.readSkillFile({ filePath: "/offerings/reference.md" });
const schema = await tools.generateOfferingsSchema({ factsAboutBusiness: ref });
await tools.writeSkillFile({ filePath: "/offerings/schema/schema.json", content: schema });

// Regenerate order schema
const orderRef = await tools.readSkillFile({ filePath: "/order-schema/reference.md" });
const orderSchema = await tools.generateOrderSchema({ factsAboutBusiness: orderRef, offeringsJsonSchema: schema });
await tools.writeSkillFile({ filePath: "/order-schema/schema/schema.json", content: orderSchema });

// Regenerate pricing, scheduling, validation (can be parallel)
// ... each follows the same pattern

// Mark clean and validate
await tools.markSkillsClean({ skillNames: ["offerings", "order-schema", "pricing-rules", "scheduling", "validation"] });
const status = await tools.validateCommit();
status;
```

### 5. Validate and commit
- Verify no dangling references to removed offering remain
- Verify pricing formula covers remaining offerings
- Call `validate_commit()`
- Show diff to user, ask "Ready to commit?"
