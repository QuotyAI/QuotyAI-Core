# Storage

Multi-collection CRUD layer backed by MongoDB. Each storage class manages one or more collections, providing typed queries, soft-delete, tenant scoping, and domain mapping for a specific business area.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      Services Layer                             │
│  (callers of storage classes)                                   │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Storage Layer                                │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────────────────┐│
│  │ Business     │ │ Conversation │ │ BusinessCodeBase         ││
│  │ Storage      │ │ Storage      │ │ StorageService           ││
│  └──────────────┘ └──────────────┘ └──────────────────────────┘│
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────────────────┐│
│  │ Tenant       │ │ LlmConfig    │ │ Chatwoot                 ││
│  │ Storage      │ │ Storage      │ │ Storage                  ││
│  └──────────────┘ └──────────────┘ └──────────────────────────┘│
│  ... plus additional storage classes                           │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                 QuotyAIMongoDb (typed collections)              │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                      MongoDB                                    │
└─────────────────────────────────────────────────────────────────┘
```

## Directory Structure

```
storage/
├── analytics-storage.ts              # Cross-tenant analytics events + subscriptions
├── api-key-storage.ts                # Tenant-scoped API keys (SHA-256 hashed)
├── dialogs-storage.ts                # Curated dialog examples + playground dialogs
├── dlq-storage.ts                    # Dead Letter Queue for failed events
├── langchain-runs.storage.ts         # LangChain run traces
├── llm-config-storage.ts             # BYOK provider credentials + model configs + overrides
├── observability-storage.ts          # Pipeline runs + LangChain observability runs
├── tenant-storage.ts                 # Tenants, users, user-tenant assignments
├── trace-sessions.storage.ts         # Trace sessions (business-level correlation)
├── voice-storage.ts                  # Voice inboxes + call sessions
│
├── assistants/
│   └── assistant-storage.ts          # Conversation state (AI memory)
│
├── businesses/
│   └── business-storage.ts           # Business entities, receipts, attachments, integrations, social media
│
├── codebase/
│   ├── file-store-backend.interface.ts   # Abstract file storage interface
│   ├── mongo-file-store-backend.service.ts # MongoDB inline file storage
│   ├── business-code-base-ide.service.ts  # Git-like version control (generations, staging, environments)
│   └── skill-metadata.service.ts          # Skill semver versioning + dependency tracking
│
├── omnichannel/
│   ├── chatwoot-storage.ts           # Chatwoot accounts, inbox bridges, reviewed conversations
│   └── conversation-storage.ts       # Conversations, contacts, messages, inboxes
│
├── skills/                           # Empty (skill logic in ai-agents/)
│
└── streaming/
    └── change-stream-watcher.ts      # Real-time MongoDB change streams → event bus
```

## Shared Patterns

| Pattern | Description |
|---------|-------------|
| **DI via tsyringe** | Every class uses `@injectable()` and receives `QuotyAIMongoDb` via constructor |
| **Soft-delete** | Nearly all collections filter by `deletedAt: { $exists: false }`; deletes set `deletedAt` |
| **Tenant scoping** | Most queries include `tenantId` for multi-tenant data isolation |
| **Domain mapping** | Private `toDomain()` mappers convert raw docs to domain objects (e.g., masks API keys) |
| **Input DTOs** | Explicit `CreateXxxInput` / `UpdateXxxInput` interfaces for write operations |
| **Cursor chaining** | MongoDB fluent API: `.find().sort().skip().limit().toArray()` |
| **findOneAndUpdate** | Updates use `{ returnDocument: 'after' }` when the updated doc is needed |
| **No base class** | Each storage class is standalone; no shared abstract base |

## Storage Classes by Domain

### Core

| Class | File | Collections | Purpose |
|-------|------|------------|---------|
| `TenantStorage` | `tenant-storage.ts` | `tenants`, `users`, `user-tenants` | Multi-tenant hierarchy, user assignment, RBAC roles |
| `ApiKeyStorage` | `api-key-storage.ts` | `api-keys` | API key CRUD with SHA-256 hashing and validation |
| `BusinessStorage` | `businesses/business-storage.ts` | `business-entities`, `business-entities-receipts`, `business-entity-attachments`, `business-entities-integrations`, `business-entity-social-media-data` | Business entities, receipts OCR, file attachments, integrations, social media scraping |

### Omnichannel

| Class | File | Collections | Purpose |
|-------|------|------------|---------|
| `ConversationStorage` | `omnichannel/conversation-storage.ts` | `native-inbox-conversations`, `native-inbox-contacts`, `native-inbox-facebook-messages`, `native-inbox-telegram-messages`, `native-inboxes` | Conversations, contacts, messages (FB/Telegram), inbox configs |
| `ChatwootStorage` | `omnichannel/chatwoot-storage.ts` | `external-chatwoot-accounts`, `chatwoot-inbox-bridges`, `external-chatwoot-reviewed-conversations` | Chatwoot platform integration |
| `VoiceStorage` | `voice-storage.ts` | `voice-inboxes`, `voice-inbox-sessions` | Voice inboxes, call sessions with transcript management |
| `DlqStorage` | `dlq-storage.ts` | `unified-dlq` | Dead Letter Queue for failed events (hard delete) |

### AI & Observability

| Class | File | Collections | Purpose |
|-------|------|------------|---------|
| `ObservabilityStorage` | `observability-storage.ts` | `pipeline-runs`, `langchain-observability-runs` | Pipeline run phases + LLM agent run metadata |
| `LangChainRunsStorage` | `langchain-runs.storage.ts` | `langchain-runs` | LangChain run traces with parent/child hierarchy |
| `TraceSessionsStorage` | `trace-sessions.storage.ts` | `trace-sessions` | Business-level trace correlation |
| `AssistantStorage` | `assistants/assistant-storage.ts` | `business-entity-conversation-states` | Per-conversation AI state (memory) |
| `DialogsStorage` | `dialogs-storage.ts` | `curated-dialog-examples`, `playground-test-dialogs` | RAG training data + playground test dialogs |

### Codebase (Git-like Version Control)

| Class | File | Collections | Purpose |
|-------|------|------------|---------|
| `BusinessCodeBaseStorageService` | `codebase/business-code-base-ide.service.ts` | `business-code-base-file-versions`, `business-code-base-generations`, `business-code-base-staging-areas`, `business-code-base-environment-events`, `business-entities` (embedded `codeBase`) | Generations, staging areas, environment heads, promotion/rollback, LCS diffing |
| `MongoFileStoreBackend` | `codebase/mongo-file-store-backend.service.ts` | `business-code-base-file-versions` | Inline file content storage (immutable versions) |
| `SkillMetadataService` | `codebase/skill-metadata.service.ts` | `business-code-base-staging-areas` | Skill semver versioning + dependency tracking |

### Infrastructure

| Class | File | Collections | Purpose |
|-------|------|------------|---------|
| `LlmConfigStorage` | `llm-config-storage.ts` | `llm-provider-credentials`, `llm-model-configs`, `llm-config-overrides` | BYOK provider credentials, model configs, hierarchical overrides |
| `AnalyticsStorage` | `analytics-storage.ts` | `cross-tenant-analytical-events`, `cross-tenant-analytical-event-subscriptions`, `cross-tenant-analytical-event-notifications` | Cross-tenant analytics events + subscriptions |
| `ChangeStreamWatcher` | `streaming/change-stream-watcher.ts` | Watches key collections | Real-time MongoDB change streams → event bus (not CRUD) |

## Codebase Subsystem

The `codebase/` subdirectory implements a **git-like version control system** for business entity configurations (skill files, schemas, scripts).

### Concepts

| Concept | Analogy | Description |
|---------|---------|-------------|
| **Environment** | Branch | Isolated namespace (`next`, `live`, or custom) |
| **Generation** | Commit | Immutable snapshot of file versions in an environment |
| **Staging Area** | Working copy | Mutable overlay for edits/deletes before sealing |
| **HEAD** | Branch pointer | Embedded on business entity, points to current generation per environment |
| **Promote** | Merge/deploy | Moves `next` generation to `live` |
| **Rollback** | `git revert` | Reverts `live` to a historical generation |

### Workflow

```
1. ensureSeeded()       → Create initial NEXT and LIVE generations
2. openStagingArea()    → Create mutable working copy
3. putVersionToStaging() → Add/edit files in staging
4. deleteKeyFromStaging() → Remove files from staging
5. sealStagingAreaIntoGeneration() → Seal staging → PROPOSED generation
6. acquireLock()        → Advisory lock on environment (30min timeout)
7. swapGenerationPointer() → CAS atomic pointer swap
8. promote()            → NEXT → LIVE
9. rollback()           → LIVE → historical generation
```

### Key Operations

| Operation | Method | Description |
|-----------|--------|-------------|
| **Read file** | `resolveKeyFromGeneration()` | Reads a file's content from a generation |
| **Write file** | `writeFile()` | Creates version, forks generation, CAS swaps pointer |
| **Delete file** | `deleteFile()` | Forks generation without the key, CAS swaps |
| **Stage edit** | `putVersionToStaging()` | Creates version, adds to pending edits |
| **Seal staging** | `sealStagingAreaIntoGeneration()` | Merges edits/deletes with base, creates PROPOSED generation |
| **Promote** | `promote()` | NEXT → LIVE with CAS swap |
| **Rollback** | `rollback()` | LIVE → historical generation with CAS swap |
| **Diff** | `diffFileVersions()` | LCS-based line diff between two versions |
| **Compare** | `compareEnvironmentHeads()` | Added/modified/removed files between generations |

### Skill Versioning

`SkillMetadataService` manages semver versioning within staging areas:

- `bumpSkillVersion()` — Auto-increments patch/minor/major, marks dirty dependents
- `detectStaleSkills()` — Checks dependency ranges via `semver.satisfies()`
- `validateCommit()` — Ensures no dirty skills and all ranges satisfied
- `markDirty()` / `markClean()` — `$addToSet` / `$pull` on dirty skills array

## Complete Collection Inventory

For the current list of all MongoDB collections and their storage classes, inspect each `*-storage.ts` file and its collection references directly. Collection names and counts change as the platform evolves — the source of truth is the codebase, not this README.

## Key Patterns

### Soft-Delete

Most collections use `deletedAt` for soft-delete. Filter with `{ deletedAt: { $exists: false } }`, delete with `{ $set: { deletedAt: new Date() } }`. Exceptions: `DlqStorage` and `LangChainRunsStorage` use hard delete.

### CAS (Compare-and-Swap) Locking

`BusinessCodeBaseStorageService` uses CAS for atomic pointer swaps — only succeeds if the current pointer matches the expected value:

```typescript
{ $set: { 'codeBase.environments.live.currentGenerationId': toGenId } }
// Condition: currentGenerationId === fromGenId
```

### Advisory Locking

Environment-level locks with stale timeout (30 minutes):

```typescript
// Acquire: set lock fields with timestamp
{ $set: { 'codeBase.environments.next.lockThreadId': threadId, 'lockAcquiredAt': new Date() } }
// Release: unset lock fields
{ $unset: { 'codeBase.environments.next.lockThreadId': '', 'lockAcquiredAt': '' } }
```

### LCS Diffing

`BusinessCodeBaseStorageService.diffFileVersions()` uses Longest Common Subsequence for line-level diffs between two file versions.

### Array Manipulation

`VoiceStorage` uses MongoDB `$push` with `$each` and `$position: 0` for prepending transcript entries, and positional `$` for updating specific entries in-place.
