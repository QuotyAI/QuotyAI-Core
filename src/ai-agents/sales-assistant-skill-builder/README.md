# Sales Assistant Skill Builder

A two-tier AI agent system for managing a business's sales assistant knowledge base. Business owners can add/remove offerings, update pricing, and create custom skills through natural language conversations.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        User Message                             │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│              Intent Classifier (pre-routing)                    │
│  Classifies: query | update + pattern (add-offering, etc.)     │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Main Agent (Owner-facing)                     │
│  Reads skill files, edits knowledge docs (skill.md, ref.md)    │
│  Tools: read_skill_file, update_kb, ask_user, commit_changes   │
└──────────┬───────────────────────────────────┬──────────────────┘
           │                                   │
           │ (dirty skills exist)              │ (all clean)
           ▼                                   ▼
┌─────────────────────────────┐    ┌──────────────────────────────┐
│  Skill Code Generator       │    │  Summary + Commit            │
│  (codegen subagent)         │    │  (requires human approval)   │
│  Regenerates schemas,       │    └──────────────────────────────┘
│  scripts, tools, config     │
│  Tools: 9x generate_*,      │
│  write_resource, grade_     │
│  cascade, mark_clean        │
└─────────────────────────────┘
```

### Two Ownership Layers

| Layer | Who writes | Files | Tool |
|-------|-----------|-------|------|
| Knowledge docs | Main agent | `skill.md`, `reference.md` | `update_kb` |
| Generated resources | Codegen subagent | `schema/`, `scripts/`, `tools/`, `config/` | `write_resource` + `generate_*` |

## Directory Structure

```
sales-assistant-skill-builder/
├── index.ts                              # Barrel export
├── types.ts                              # Shared type definitions
├── utils.ts                              # File tree & frontmatter helpers
├── system-prompt.ts                      # Deprecated re-export
│
├── sales-assistant-skill-builder-deep-agent.ts       # Main agent factory
├── sales-assistant-skill-builder-intent-classifier.ts # Intent classification
├── sales-assistant-skill-builder-skill-file-backend.ts # Virtual filesystem (MongoDB)
│
├── prompts/
│   ├── main-system-prompt.ts             # Main agent system prompt
│   └── codegen-system-prompt.ts          # Codegen subagent system prompt
│
├── tools/
│   ├── kb-tools.ts                       # read_skill_file, update_kb
│   ├── resource-tools.ts                 # write_resource (codegen)
│   ├── versioning-tools.ts               # ask_user, status, commit, grade, mark-clean
│   ├── path-guards.ts                    # Path allowlist enforcement
│   └── code-gen-tools.ts                 # 9 generate_* wrapper tools
│
├── subagents/
│   └── skill-code-generator.ts           # Unified codegen subagent
│
├── subagent-tools/
│   ├── shared.ts                         # Code validation sandbox
│   ├── delete-sales-assistant-skill-file-tool.ts # Soft-delete tool
│   ├── executables-examples.ts           # Few-shot example data
│   ├── sales-assistant-code-generation-subagents.ts # DEPRECATED
│   ├── orders/                           # Order schema + validation agents
│   ├── offerings/                        # Offerings schema agent (3-step pipeline)
│   ├── instructions/                     # Router, callback, condition, tool agents
│   └── functions/                        # Pricing formula, scheduling agents
│
├── utils/
│   ├── subagent-progress.ts              # Human-readable progress labels
│   └── semver-bump.ts                    # Semver version helpers
│
└── patterns/                             # Reference playbooks for known patterns
    ├── common/dependency-graph.md        # Locked skill dependency graph
    ├── add-offering/SKILL.md
    ├── remove-offering/SKILL.md
    ├── update-price/SKILL.md
    └── add-user-skill/SKILL.md
```

## Core Components

### Intent Classifier (`sales-assistant-skill-builder-intent-classifier.ts`)

Pre-routes incoming messages before the main agent processes them. Returns:
- `mode`: `'query'` or `'update'`
- `pattern`: `'add-offering' | 'remove-offering' | 'update-price' | 'add-user-skill' | null`
- `confidence`: `0.0–1.0`

### Deep Agent (`sales-assistant-skill-builder-deep-agent.ts`)

The main agent factory. Assembles:
1. LLM (temperature 0.1)
2. System prompt (with dynamic file tree)
3. Main agent tools (read, update, versioning)
4. Codegen subagent (with its own tools + QuickJS code interpreter middleware)
5. Interrupt policies (`commit_changes` always requires human approval)

### Skill File Backend (`sales-assistant-skill-builder-skill-file-backend.ts`)

Virtual filesystem implementing `BackendProtocolV2` from the `deepagents` framework. Backed by MongoDB via `BusinessCodeBaseStorageService`. Provides:
- `read`, `write`, `edit`, `ls`, `glob`, `grep`
- In-memory file cache populated on `initialize()`
- Atomic writes with generation forking

### Skill Code Generator Subagent (`subagents/skill-code-generator.ts`)

Unified codegen worker that replaces 9 legacy individual subagents. Uses QuickJS code interpreter middleware to orchestrate multi-skill regeneration deterministically via JavaScript. Timeout: 120s, max PTC calls: 512.

### Code Generation Services (`subagent-tools/`)

| Service | File | Purpose |
|---------|------|---------|
| Offerings Schema | `offerings/ai-offerings-json-schema-generation.agent.ts` | 3-step pipeline: blueprint → enrichment → assembly |
| Order Schema | `orders/ai-order-json-schema-generation.agent.ts` | JSON Schema for order input |
| Order Validation | `orders/ai-order-validation-function-generation.agent.ts` | `validateOrder()` TypeScript function |
| Pricing Formula | `functions/ai-pricing-formula-generation.agent.ts` | `quoteOrder()` with tiers, discounts, taxes |
| Scheduling Function | `functions/ai-scheduling-transformation-function-generation.agent.ts` | `transformToCheckAvailability()` for Google Calendar |
| Router | `instructions/ai-deterministic-router-generation.agent.ts` | Pre-LLM routing function |
| Callback | `instructions/ai-deterministic-callback-generation.agent.ts` | Post-LLM callback function |
| Condition | `instructions/ai-conditional-prompt-generation.agent.ts` | Conditional instruction inclusion |
| Instruction Tool | `instructions/ai-instruction-tool-function-generation.agent.ts` | Custom tool function + JSON Schema |

## Data Flow

1. **User sends message** → Intent classifier determines query/update and matching pattern
2. **Main agent reads current state** → Uses `read_skill_file` to load relevant skill files
3. **Main agent plans and edits** → Uses `update_kb` to modify `skill.md`/`reference.md` (auto-bumps version, marks dirty dependents)
4. **Main agent delegates codegen** → When dirty skills exist, calls `task(skill-code-generator)`
5. **Codegen regenerates resources** → Follows dependency order: offerings → order → pricing/scheduling/validation (parallel). Router/callback/condition are independent.
6. **Codegen validates** → `grade_cascade` checks: no dirty skills, dependency ranges satisfied, versions valid
7. **Codegen loops until clean** → Repeats generation + grading until all skills pass
8. **Main agent summarizes** → Presents results to user, offers `commit_changes` (always requires human approval)

## Key Design Decisions

### Path-Based Security

Enforced at the tool boundary in `path-guards.ts`:
- `update_kb` can only write `skill.md` or `reference.md`
- `write_resource` can only write under `schema/`, `scripts/`, `tools/`, `config/`

This is code-enforced, not just prompt-instructed.

### Locked vs. User Skills

| Type | `skill.md` | `reference.md` | `locked_by` |
|------|-----------|----------------|-------------|
| Locked | Platform-owned (read-only) | Editable | `offerings`, `order`, `pricing`, `scheduling`, `validation`, `router`, `callback`, `condition`, `instruction-tool` |
| User | Editable | N/A | None |

### Automatic Versioning

Every `update_kb` call automatically:
1. Bumps the skill version (semver)
2. Marks the changed skill as dirty
3. Identifies stale dependents (range-stale + graph-stale on major/minor)

### Cascade Order

Based on the dependency graph in `patterns/common/dependency-graph.md`:

```
offerings → order → pricing (parallel)
                 → scheduling (parallel)
                 → validation (parallel)

router (independent)
callback (independent)
condition (independent)
```

### Human-in-the-Loop

- `commit_changes` **always** requires human approval (LangGraph `interrupt`)
- In `APPROVAL_REQUIRED` mode, `update_kb` also requires approval
- `ask_user` tool pauses for human input during codegen

### Quality Gate

The `grade_cascade` tool evaluates a rubric before allowing commit:
- No dirty skills remaining
- All dependency version ranges satisfied
- All skill versions valid

If `needs_revision`, the codegen loop continues.

## Tools Reference

### Main Agent Tools

| Tool | Purpose |
|------|---------|
| `read_skill_file` | Read any skill file |
| `update_kb` | Write/edit `skill.md` or `reference.md` (auto-bumps version) |
| `ask_user` | Pause for human input (LangGraph interrupt) |
| `get_skill_status` | Get versions, dependencies, dirty skills |
| `commit_changes` | Seal staging area (requires human approval) |

### Codegen Subagent Tools

| Tool | Purpose |
|------|---------|
| `read_skill_file` | Read any skill file |
| `write_resource` | Write to `schema/`, `scripts/`, `tools/`, `config/` |
| `generate_offerings_schema` | Generate offerings JSON Schema |
| `generate_order_schema` | Generate order JSON Schema |
| `generate_pricing_formula` | Generate pricing formula |
| `generate_scheduling_function` | Generate scheduling transformation |
| `generate_validation_function` | Generate order validation |
| `generate_router_function` | Generate pre-LLM router |
| `generate_callback_function` | Generate post-LLM callback |
| `generate_condition_function` | Generate conditional prompt |
| `generate_instruction_tool` | Generate custom tool function |
| `get_skill_status` | Get versions, dependencies, dirty skills |
| `mark_skills_clean` | Mark skills as regenerated |
| `grade_cascade` | Validate all skills pass quality rubric |

## Patterns

Reference playbooks for known user request types:

| Pattern | Directory | Description |
|---------|-----------|-------------|
| Add Offering | `patterns/add-offering/` | Add a new service/product to the catalog |
| Remove Offering | `patterns/remove-offering/` | Remove a service/product (checks for references) |
| Update Price | `patterns/update-price/` | Update pricing rules |
| Add User Skill | `patterns/add-user-skill/` | Create a custom skill (FAQ, loyalty, etc.) |

Each pattern includes a `SKILL.md` with step-by-step instructions the agent follows.

## Dependencies

- `deepagents` framework (agent orchestration, `BackendProtocolV2`, `createDeepAgent`)
- `@langchain/core` (LLM abstraction, tools, structured output)
- `@langchain/quickjs` (JavaScript code interpreter middleware)
- `@langchain/langgraph` (interrupt mechanism for human-in-the-loop)
- `zod` (schema validation)
- `semver` (version range validation)
- `BusinessCodeBaseStorageService` (MongoDB file storage)
- `SkillMetadataService` (skill version/dependency tracking)

## Configuration

The deep agent factory (`buildSalesAssistantSkillBuilderDeepAgent`) accepts:

```typescript
{
  llmConfig,              // LLM provider config
  backend,                // SkillFileBackend instance
  checkpointer,           // LangGraph state checkpointer
  store,                  // LangGraph store
  mode,                   // 'APPROVAL_REQUIRED' | 'AUTO_COMMIT'
  languages,              // Supported language codes
  businessEntityId,       // Business entity identifier
  codegenServices,        // 9 code generation agent services
  skillMetadata,          // SkillMetadataService instance
  stagingAreaId,          // Staging area identifier
  commitFn,               // Commit callback function
}
```
