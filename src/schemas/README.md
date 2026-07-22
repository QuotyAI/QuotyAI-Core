# Schemas

Zod validation schemas for all domain objects in the QuotyAI platform. Every schema includes TypeScript type inference via `z.infer<>` and OpenAPI metadata via `.meta({ ref: '...' })` annotations.

## Directory Structure

```
schemas/
├── index.ts                                          # Barrel export (handles name clashes)
├── enums.schema.ts                                   # Platform enums (channels, LLM, industries, voice, messages, business, codebase, pipeline, etc.)
├── common.schema.ts                                  # Shared building blocks (ObjectId, Money, pagination, OCR)
├── error.schema.ts                                   # Error response schemas (404, 401, 403, 400, 409)
├── auth.schema.ts                                    # User auth (create user, token response)
├── cross-tenant-analytical-events.schema.ts          # Analytics events with discriminated union payloads
├── langchain-runs.schema.ts                          # LangChain run documents + trace sessions
├── llm-observability.schema.ts                       # LLM observability (runs, messages, tool calls)
├── rate-limiter.schema.ts                            # Rate limiter stats
├── webhook-processor.schema.ts                       # Webhook processor metrics/health
├── file-validation.ts                                # File MIME types, size limits, validation
│
├── auth/
│   └── current-user.schema.ts                        # Current user session schema
│
├── assistants/
│   ├── sales-assistants.schema.ts                    # Sales assistant entity + CRUD
│   ├── sales-assistant-pipeline-run.schema.ts        # Pipeline run phases + stats
│   ├── sales-assistant-pipeline-steps.schema.ts      # Pipeline step definitions
│   ├── sales-assistant-playground.schema.ts          # Playground test schemas
│   ├── langchain-agent-protocol.schema.ts            # LangChain agent protocol (WebSocket streaming)
│   └── management-assistants.schema.ts               # Management assistant config
│
├── businesses/
│   ├── business-entities.schema.ts                   # Core business entity + CRUD + social media
│   ├── business-entity-attachments.schema.ts         # File attachments with OCR
│   ├── business-data-export-import.schema.ts         # Data export/import/migration
│   ├── dialogs.schema.ts                             # Curated dialogs + playground dialogs
│   ├── ocr.schema.ts                                 # OCR requests + extraction results
│   ├── receipt.schema.ts                             # Financial receipts + line items
│   └── social-media.schema.ts                        # Social media data storage
│
├── business-code-base/
│   ├── generations.schema.ts                         # Generation manifests
│   ├── files.schema.ts                               # File version entries
│   └── environments.schema.ts                        # Environment heads + staging areas
│
├── omnichannel/
│   ├── native-inbox-common.schema.ts                 # Shared omnichannel foundation
│   ├── telegram.schema.ts                            # Telegram Bot API
│   ├── facebook.schema.ts                            # Facebook Messenger
│   ├── chatwoot.schema.ts                            # Chatwoot integration
│   ├── voice-native-inbox.schema.ts                  # Voice call channel
│   ├── google-calendar.schema.ts                     # Google Calendar integration
│   └── silent-suggestion.schema.ts                   # AI silent suggestion feature
│
└── settings/
    ├── api-keys.schema.ts                            # API key CRUD
    ├── llm-config.schema.ts                          # LLM provider credentials + model configs
    ├── onboarding.schema.ts                          # Tenant onboarding flow
    ├── languages.schema.ts                           # Language configuration
    └── tenants.schema.ts                             # Tenant + user-tenant assignment
```

## Foundation Files

### `enums.schema.ts`

The largest file. Defines TypeScript enums with corresponding Zod schemas. Key enum groups:

| Group | Enums |
|-------|-------|
| **Channels** | `NativeInboxChannelType`, `InboxBridgeType`, `VoiceInboxChannelType`, `StatelessApiChannelType`, `UnifiedInboxChannelType` |
| **LLM** | `LLMProvider`, `LLMProcessType`, `LLMOverrideLevel`, `LLMAgentId`, `LlmMessageRole` |
| **Industries** | `Industry` |
| **Voice** | `VoiceCallDirection`, `VoiceCallStatus`, `VoiceProvider`, `VoiceLanguage` |
| **Messages** | `MessageDirection`, `MessageStatusEnum`, `SenderTypeEnum`, `InternalMessageType` |
| **Business** | `FactTagEnum`, `FactFormatEnum`, `ReceiptType`, `PaymentMethod`, `AssistantTone`, `PitchIntensity` |
| **Codebase** | `BusinessCodeBaseGenerationState`, `BusinessCodeBaseStagingAreaState`, `BusinessCodeBaseEnvironmentEventAction`, `SkillNodeLoader` |
| **Pipeline** | `PhaseStatus`, `PipelineRunStatus`, `TodoStatus` |
| **Telegram** | `TelegramChatType`, `TelegramMessageType`, `ParseMode` |
| **Facebook** | `FacebookTokenStatus`, `FacebookAttachmentType` |
| **OCR** | `ImageQuality`, `ImageOrientation`, `TextDensity`, `ImageOcrVisualElementType`, `ImageOcrKeyInformationCategory` |

Also exports `LOCKED_SKILL_NAMES` and `SALES_ASSISTANT_LOCKED_SKILL_CONFIGURATIONS` — the platform-owned skill configurations with their required/generated/user-editable resources.

### `common.schema.ts`

Shared building blocks used across all domains:

| Schema | Purpose |
|--------|---------|
| `MongoDbIdParamSchema` | ObjectId string → `ObjectId` transform with validation |
| `createMongoDbIdSchema()` | Factory for field-name-aware ID schemas |
| `PaginationParamsSchema` | Page, limit, sort, order |
| `DateRangeSchema` | Start/end date range |
| `SuccessResponseSchema` | Generic success response |
| `PaginatedResponseSchema<T>` | Generic paginated response factory |
| `MoneySchema` | Amount + currency |
| `UnifiedConversationIdSchema` | Channel type + conversation ID |
| `LlmConversationHistoryMessageSchema` | Message content + role + timestamp |
| `ImageOcrResultSchema` | Comprehensive OCR extraction result |
| `ImageOcrMetadataSchema` | Image quality/orientation metadata |

### `error.schema.ts`

Standard error response schemas:

| Schema | HTTP Status |
|--------|------------|
| `ErrorResponseSchema` | Generic error (500) |
| `ValidationErrorSchema` | Validation error (422) |
| `NotFoundErrorSchema` | Not found (404) |
| `UnauthorizedErrorSchema` | Unauthorized (401) |
| `ForbiddenErrorSchema` | Forbidden (403) |
| `BadRequestErrorSchema` | Bad request (400) |
| `ConflictErrorSchema` | Conflict (409) |

### `file-validation.ts`

File upload validation:

- `ALLOWED_AGENT_FILE_MIME_TYPES` — Images, PDFs, text
- `ALLOWED_ATTACHMENT_MIME_TYPES` — Superset adding Word/Excel
- `MAX_FILE_SIZE_BYTES` — Configurable max file size
- `AgentFileSchema` — Filename + MIME + base64 data with validation
- `ProcessFilesRequestSchema` — Array of files
- `classifyFile()` — MIME → category (image/pdf/text)
- `sanitizeFilename()` — Strip unsafe characters

## Schema Files by Domain

### Core

| File | Purpose |
|------|---------|
| `auth.schema.ts` | User creation, response, tenant summary, token response |
| `auth/current-user.schema.ts` | Current user session |
| `cross-tenant-analytical-events.schema.ts` | Events with discriminated union payloads, subscriptions, notifications |
| `settings/api-keys.schema.ts` | API key CRUD |
| `settings/llm-config.schema.ts` | Provider credentials, model configs, overrides |
| `settings/tenants.schema.ts` | Tenant + user-tenant assignment CRUD |
| `settings/onboarding.schema.ts` | Tenant onboarding flow |
| `settings/languages.schema.ts` | Language configuration |

### Businesses

| File | Purpose |
|------|---------|
| `business-entities.schema.ts` | Core business entity, CRUD, social media data (Facebook/Instagram/TikTok), scrape results |
| `business-entity-attachments.schema.ts` | File attachments with OCR extraction data |
| `business-data-export-import.schema.ts` | Export, import, migrate data between business entities |
| `dialogs.schema.ts` | Curated training dialogs (with vector embeddings), playground test dialogs |
| `ocr.schema.ts` | OCR requests, extraction results, attachment creation with file validation |
| `receipt.schema.ts` | Financial receipts, line items, CRUD, OCR, modifications |
| `social-media.schema.ts` | Social media data storage, scrape requests/results |

### Omnichannel

| File | Purpose |
|------|---------|
| `native-inbox-common.schema.ts` | **Foundation**: contacts, messages (multiple attachment types), conversations, AI assignment, inbox stats |
| `telegram.schema.ts` | Telegram API objects, webhook updates, payments, bot management, inbox CRUD |
| `facebook.schema.ts` | Facebook pages, OAuth, webhooks (messages/deliveries/read receipts), inbox CRUD |
| `chatwoot.schema.ts` | External accounts, inbox bridges, conversation review, agent bots |
| `voice-native-inbox.schema.ts` | Voice inboxes, calls, rooms, transcripts, sessions |
| `google-calendar.schema.ts` | Calendar OAuth, settings, selection, integrations |
| `silent-suggestion.schema.ts` | AI-generated reply suggestions for agents |

### Assistants

| File | Purpose |
|------|---------|
| `sales-assistants.schema.ts` | Sales assistant entity + CRUD |
| `sales-assistant-pipeline-run.schema.ts` | Pipeline run phases, stats, responses |
| `sales-assistant-pipeline-steps.schema.ts` | Pipeline step definitions |
| `sales-assistant-playground.schema.ts` | Playground test schemas |
| `langchain-agent-protocol.schema.ts` | WebSocket streaming protocol, thread lifecycle |
| `management-assistants.schema.ts` | Management assistant config (notification receivers) |

### Codebase

| File | Purpose |
|------|---------|
| `generations.schema.ts` | Generation manifests, states, diff summaries |
| `files.schema.ts` | File version entries, storage metadata |
| `environments.schema.ts` | Environment heads, staging areas, advisory locks |

### LLM Observability

| File | Purpose |
|------|---------|
| `langchain-runs.schema.ts` | LangChain run documents, trace sessions, API responses |
| `llm-observability.schema.ts` | LLM run responses, messages, tool calls, usage metadata, config |

## Key Patterns

### Barrel Export with Name Clash Resolution

`index.ts` uses wildcard exports for most files, but explicit named exports where names clash:

```typescript
// Wildcard for most
export * from './enums.schema.js';
export * from './common.schema.js';

// Explicit for clashes (PhaseStatus, PipelineRunStatus clash with enums)
export { PhaseStatusSchema, SalesAssistantPipelineRunSchema } from './assistants/...';
export type { PhaseStatus as PhaseStatusType } from './assistants/...';
```

### Discriminated Unions

Cross-tenant events use `z.discriminatedUnion` for type-safe payloads:

```typescript
const CrossTenantAnalyticalEventPayloadSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('user:signed_up'), payload: UserSignedUpPayloadSchema }),
  z.object({ type: z.literal('business_entity:created'), payload: BusinessEntityCreatedPayloadSchema }),
]);
```

### Other Patterns

- **`superRefine` for cross-field validation** — Event creation validates `z.unknown()` payloads against type-specific schemas via `safeParse` in a `superRefine` callback
- **ObjectId transform** — `MongoDbIdParamSchema` validates 24-char hex strings and transforms to `ObjectId` instances
- **OpenAPI metadata** — All schemas include `.meta({ ref: '...' })` for swagger/OpenAPI generation
- **Factory functions** — `PaginatedResponseSchema<T>` is a generic factory that wraps any item schema in a paginated response structure
