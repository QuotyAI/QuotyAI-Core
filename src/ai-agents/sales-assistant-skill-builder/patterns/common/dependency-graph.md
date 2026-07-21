# Dependency Graph — Cascade Reference

## Ownership

| Layer | Who writes | Tool |
|-------|------------|------|
| `skill.md`, `reference.md` | Main agent | `update_kb` (auto version + dirty) |
| `schema/`, `scripts/`, `tools/`, `config/` | `skill-code-generator` | `write_resource` + `generate_*` |

Main agent never writes resources. Codegen never edits knowledge docs.

## Locked Skill Dependencies

```
offerings_schema → order_schema → pricing_formula
                                 → scheduling_function
                                 → validation_function

router         (independent)
callback       (independent)
system_prompt  (independent)
```

## Cascade Rules

1. **offerings_schema** knowledge/docs first (defines product/service types)
2. **order_schema** depends on offerings (references product types)
3. **pricing_formula**, **scheduling_function**, **validation_function** depend on order schema
4. **router**, **callback**, **system_prompt** are independent — no cascade needed
5. After all knowledge edits for a turn, main calls `task(skill-code-generator)` once

## Parallelization

After `order_schema` is regenerated, these can run in parallel:
- `pricing_formula`
- `scheduling_function`
- `validation_function`

## What Each Skill Controls

| Skill | Name | Controls |
|-------|------|----------|
| offerings_schema | offerings | Products/services catalog schema |
| order_schema | order-schema | Order input structure |
| pricing_formula | pricing-rules | Price calculation logic |
| scheduling_function | scheduling | Availability checking logic |
| validation_function | validation | Order validation logic |
| router | router | Pre-LLM routing decisions |
| callback | callback | Post-LLM callback actions |
| system_prompt | system-prompt | System prompt + persona |

## Resource Types Per Skill

Each locked skill has these resource types:
- `/skill.md` — instructions + YAML frontmatter (platform-owned for locked skills)
- `/reference.md` — fact data (user-editable via main agent)
- `/scripts/function.js` — generated executable code (codegen only)
- `/schema/schema.json` — JSON Schema generated from reference (codegen only)
- `/schema/schema.ts` — TypeScript type (auto-derived, read-only)
- `/schema/dereferenced.json` — Dereferenced schema (auto-derived, read-only)
