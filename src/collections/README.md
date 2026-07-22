# Collections

MongoDB document type definitions for all collections in the `quotyai` database. These TypeScript interfaces define the shape of every document the storage layer reads and writes.

## Relationship to Storage

```
collections/          →  storage/            →  services/
(document types)         (CRUD operations)      (business logic)
```

- **Collections** define the *shape* of MongoDB documents (interfaces only, no logic)
- **Storage** classes use these types to perform typed queries against MongoDB
- **Services** call storage methods to implement business operations

## Directory Structure

```
collections/
├── index.ts                              # Barrel re-export
├── common.collections.ts                 # Shared sub-document types (Money, QuoteResult, etc.)
├── users-tenants.collections.ts          # Tenants, users, user-tenant assignments
├── api-keys.collections.ts               # Tenant-scoped API keys
├── businesses.collections.ts             # Business entities, receipts, attachments, integrations, social media
├── business-code-base.collections.ts     # Git-like version control (generations, staging areas, environments)
├── assistants.collections.ts             # Conversation state, quick config, playground dialogs
├── omnichannel.collections.ts            # Native inboxes, conversations, messages, voice, Chatwoot
├── byok.collections.ts                   # LLM provider credentials, model configs, overrides
├── analytics.collections.ts              # Cross-tenant analytics events, subscriptions, notifications
├── observability.collections.ts          # Pipeline runs, LangChain observability runs
├── langchain-runs.collection.ts          # LangChain run traces (flat, per-run storage)
└── trace-sessions.collection.ts          # Business-level trace correlation
```

## Dependency Graph

```
common.collections.ts  (leaf — no collection deps)
  │
  ├── assistants.collections.ts  (depends on common, omnichannel)
  │     │
  │     └── business-code-base.collections.ts  (depends on assistants)
  │           │
  │           └── businesses.collections.ts  (depends on assistants, common, business-code-base)
  │
omnichannel.collections.ts  (leaf — no collection deps)
  │
  ├── trace-sessions.collection.ts  (depends on omnichannel, byok)
  ├── observability.collections.ts  (depends on omnichannel, byok)
  │
byok.collections.ts  (leaf — no collection deps)

api-keys.collections.ts        (leaf — no collection deps)
analytics.collections.ts       (leaf — no collection deps)
users-tenants.collections.ts   (leaf — no collection deps)
langchain-runs.collection.ts   (leaf — no collection deps)
```

## Collection Files by Domain

### Leaf Files (No Dependencies)

| File | Collections | Document Types | Purpose |
|------|------------|----------------|---------|
| `common.collections.ts` | None (sub-documents) | — | Shared types: `Money`, `QuoteResult`, `OrderValidationResult`, `ReceiptMenuItemDoc`, scheduling types |
| `users-tenants.collections.ts` | `tenants`, `users`, `user-tenants` | — | Multi-tenant hierarchy: `TenantDoc`, `UserDoc`, `UserTenantDoc` |
| `api-keys.collections.ts` | `api-keys` | — | `ApiKeyDoc` — SHA-256 hashed API keys with expiry |
| `analytics.collections.ts` | `cross-tenant-analytical-events`, `cross-tenant-analytical-event-subscriptions`, `cross-tenant-analytical-event-notifications` | — | Event type docs + subscription + notification + template |
| `langchain-runs.collection.ts` | `langchain-runs` | — | `LangChainRunDoc` — flat run traces with parent/child hierarchy |
| `byok.collections.ts` | `llm-provider-credentials`, `llm-model-configs`, `llm-config-overrides` | — | BYOK provider credentials, model configs, override decision matrix |
| `omnichannel.collections.ts` | `native-inboxes`, `native-inbox-conversations`, `native-inbox-contacts`, `native-inbox-facebook-messages`, `native-inbox-telegram-messages`, `voice-inboxes`, `voice-inbox-sessions`, `chatwoot-inbox-bridges`, `external-chatwoot-accounts`, `external-chatwoot-reviewed-conversations` | — | Inboxes, conversations, messages, voice, handover, Chatwoot bridge |

### Dependent Files

| File | Collections | Depends On | Purpose |
|------|------------|-----------|---------|
| `assistants.collections.ts` | `business-entity-conversation-states`, `business-entity-playground-test-dialogs` | common, omnichannel | Conversation state, quick config, management config, loaded skills |
| `business-code-base.collections.ts` | `business-code-base-file-versions`, `business-code-base-generations`, `business-code-base-staging-areas`, `business-code-base-environment-events` | assistants | Git-like VCS: file versions, generations, staging areas, environment events |
| `businesses.collections.ts` | `business-entities`, `business-entities-integrations`, `business-entities-receipts`, `business-entity-attachments`, `business-entity-social-media-data`, `curated-dialog-examples` | assistants, common, business-code-base | Core business entity + all sub-entities |
| `observability.collections.ts` | `langchain-observability-runs`, `pipeline-runs` | omnichannel, byok | Enriched LangChain runs + pipeline phase tracking |
| `trace-sessions.collection.ts` | `trace-sessions` | omnichannel, byok | Business-level trace correlation layer |

## Complete Collection Inventory

For the current list of all MongoDB collections and their defining files, inspect the exports in `collections/index.ts` and each `*.collections.ts` file directly. Collection names and counts change as the platform evolves — the source of truth is the codebase, not this README.

## Key Document Types

### `BusinessEntityDoc` (`businesses.collections.ts`)

The core domain object. Contains tenant config, industry, currency, timezone, embedded code base head, skill language settings, management assistant config, and notification settings.

### `NativeInboxConversationDoc` (`omnichannel.collections.ts`)

Links a contact to an inbox. Contains channel type, external IDs, AI reply assignment, handover data, unread counts, and message timestamps.

### `BusinessCodeBaseGenerationDoc` (`business-code-base.collections.ts`)

Immutable snapshot of files in an environment. Contains generation state (draft/proposed/approved/rejected/promoted/rolled_back), file version array, parent generation, diff summary, and skill version/dependency metadata.

### `SalesAssistantPipelineRunDoc` (`observability.collections.ts`)

Full pipeline lifecycle with 5 phases: `orderExtraction`, `deterministicRouter`, `aiAgent`, `deterministicCallback`, `afterRun`. Each phase tracks timing, status, input/output, errors, and phase-specific data.

### `LlmConfigOverrideDoc` (`byok.collections.ts`)

Decision matrix for routing LLM calls. Contains process type (CHAT_AGENT/MANAGEMENT_AGENT/CODING_AGENT), override level (CONVERSATION/INBOX/BUSINESS_ENTITY/TENANT), linked model configs, selection strategy, and context filters.

### `NativeInboxFacebookMessageDoc` / `NativeInboxTelegramMessageDoc` (`omnichannel.collections.ts`)

Channel-specific message documents. Extend `BaseNativeInboxMessageDoc` with channel-specific fields and an `events[]` array of raw webhook events for audit trail.
