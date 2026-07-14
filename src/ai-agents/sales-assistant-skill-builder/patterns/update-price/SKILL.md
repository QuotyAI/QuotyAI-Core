---
name: update-price
description: Update pricing for an existing service or product. Use when the user wants to change prices, add discounts, or modify pricing rules.
---

# Update Price

## Steps

### 1. Read current state
- Read `/pricing-rules/reference.md` to understand current pricing structure
- Read `/offerings/reference.md` to see which offerings exist
- Identify what pricing change is needed (base price, discount, addon price, etc.)

### 2. Edit pricing reference
Update `/pricing-rules/reference.md` with the new pricing information. Be specific about:
- Which offering(s) are affected
- What changed (base price, discount percentage, new tier, etc.)
- Effective date (if applicable)

### 3. Version and cascade
After editing the reference:
1. Determine semver bump: **MINOR** (pricing change, no structural impact)
2. Call `update_skill_version({ skillName: "pricing-rules", version: "X.Y.Z", dependencies: { "order-schema": ">=1.0.0 <2.0.0" } })`
3. Check returned stale skills (pricing changes usually don't cascade)
4. If regen needed, write code interpreter code:

```javascript
const ref = await tools.readSkillFile({ filePath: "/pricing-rules/reference.md" });
const offeringsTs = await tools.readSkillFile({ filePath: "/offerings/schema/schema.ts" });
const orderTs = await tools.readSkillFile({ filePath: "/order-schema/schema/schema.ts" });

const code = await tools.generatePricingFormula({ 
  factsAboutBusiness: ref, 
  offeringsTsSchema: offeringsTs, 
  orderTsSchema: orderTs 
});
await tools.writeSkillFile({ filePath: "/pricing-rules/scripts/function.js", content: code });

await tools.markSkillsClean({ skillNames: ["pricing-rules"] });
const status = await tools.validateCommit();
status;
```

### 4. Validate and commit
- Verify pricing formula covers all offerings
- Verify no pricing logic errors
- Call `validate_commit()`
- Show diff to user, ask "Ready to commit?"
