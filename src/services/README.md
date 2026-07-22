# Services

Business logic services powering QuotyAI's sales assistant platform. This layer sits between the HTTP/API routes (private) and the AI agents, providing domain operations for tenants, businesses, conversations, omnichannel integrations, and observability.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     HTTP/API Routes (private)                   │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Services Layer                             │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────────────────┐ │
│  │ Assistants  │  │ Omnichannel  │  │ Businesses             │ │
│  │ (pipeline,  │  │ (Facebook,   │  │ (CRUD, receipts OCR,   │ │
│  │  adapters,  │  │  Telegram,   │  │  attachments, social   │ │
│  │  skills)    │  │  Chatwoot,   │  │  scraping)             │ │
│  │             │  │  LiveKit)    │  │                        │ │
│  └─────────────┘  └──────────────┘  └────────────────────────┘ │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────────────────┐ │
│  │ Observab-   │  │ Onboarding   │  │ Infrastructure         │ │
│  │ ility       │  │              │  │ (LLM config, i18n,     │ │
│  │ (tracing,   │  │              │  │  encryption, storage,  │ │
│  │  runs)      │  │              │  │  rate limiter, event   │ │
│  │             │  │              │  │  bus, etc.)            │ │
│  └─────────────┘  └──────────────┘  └────────────────────────┘ │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                  AI Agents Layer (ai-agents/)                   │
│  chat-reply-deepagent · sales-assistant-skill-builder · ocr    │
└─────────────────────────────────────────────────────────────────┘
```

## Directory Structure

```
services/
├── api-key.service.ts                        # Tenant-scoped API key CRUD
├── dialogs.service.ts                        # Curated dialog examples + vector search
├── dynamic-runner.service.ts                 # Sandboxed JS execution for generated code
├── encryption.service.ts                     # AES-256-GCM envelope encryption (BYOK)
├── realtime-event-bus-for-frontend.ts        # Type-safe realtime event bus for frontend broadcasting
├── gcp-storage.service.ts                    # Google Cloud Storage operations
├── google-calendar.service.ts                # Google Calendar OAuth + integration
├── i18n.service.ts                           # Internationalization (EN, VI)
├── llm-config.service.ts                     # LLM provider config (BYOK) + overrides
├── rate-limiter.service.ts                   # Channel-agnostic rate limiting
├── tenant.service.ts                         # Multi-tenant management
├── vector-embedding.service.ts               # Gemini vector embeddings
├── voice-transcript.service.ts               # Voice call transcript storage
├── cross-tenant-analytical-event.service.ts  # Cross-tenant analytics events
├── cross-tenant-analytical-event-notification.service.ts  # Analytics notifications
│
├── assistants/                               # Chatbot pipeline & skill management
│   ├── unified-sales-assistant-chatbot.service.ts   # Main orchestrator (5-phase pipeline)
│   ├── sales-assistant-conversation-state.service.ts # Per-conversation state
│   ├── sales-assistant-skills.service.ts            # Skill file loading
│   ├── sales-assistant-skill-scaffold.service.ts    # Skill scaffolding for new businesses
│   ├── sales-assistant-skill-builder-langchain-protocol.service.ts # Skill builder agent protocol
│   ├── sales-assistant-playground.service.ts        # Playground testing
│   ├── management-assistant.chatbot.ts              # Management assistant (receipts OCR)
│   ├── error-classifier.ts                          # LLM error classification
│   ├── llm-log-callback.handler.ts                  # LLM observability callback
│   ├── inbox-adapters/                              # Channel adapters (Telegram, Facebook, Chatwoot, REST API, LiveKit voice)
│   ├── unified-sales-assistant-chatbot-helpers/     # Pipeline phase services
│   └── simulations/                                 # Agent simulation scenarios
│
├── businesses/                               # Business entity operations
│   ├── businesses.service.ts                 # Business CRUD + skill scaffolding
│   ├── business-entity-receipts.service.ts   # Receipt OCR + financial summaries
│   ├── business-entity-attachments.service.ts # File attachments + OCR
│   └── social-media-scraper.service.ts       # Facebook/Instagram/TikTok scraping
│
├── omnichannel/                              # Omnichannel messaging
│   ├── unified-native-inbox-conversation.service.ts  # Cross-channel conversation logic
│   ├── shared/                               # Channel-agnostic infrastructure
│   ├── facebook/                             # Facebook Messenger channel
│   ├── telegram/                             # Telegram Bot channel
│   ├── chatwoot/                             # Chatwoot bridge integration
│   └── voice-livekit/                        # LiveKit voice channel
│
├── observability/                            # Monitoring & tracing
│   ├── langchain-observability.service.ts    # LangChain trace sessions
│   ├── sales-assistant-pipeline-run-recorder.service.ts # Pipeline phase recording
│   └── langchain-run-tracer.ts               # Decoupled LangChain tracer
│
├── onboarding/                               # Tenant onboarding
│   └── onboarding.service.ts                 # 6-step onboarding flow
│
└── skills/                                   # Empty (skill logic in ai-agents/)
```

## Top-Level Services

| Service | File | Purpose |
|---------|------|---------|
| `ApiKeyService` | `api-key.service.ts` | Tenant-scoped API key CRUD with analytical events |
| `DialogsService` | `dialogs.service.ts` | Curated dialog examples (RAG training data) with vector-semantic search |
| `DynamicRunnerService` | `dynamic-runner.service.ts` | Sandboxed JS execution for pricing, scheduling, validation, router/callback functions |
| `EncryptionService` | `encryption.service.ts` | AES-256-GCM envelope encryption for LLM credentials (master KEK → per-tenant DEK → API keys) |
| `eventBus` | `realtime-event-bus-for-frontend.ts` | Type-safe realtime event bus for broadcasting backend state changes to frontend via Socket.IO |
| `GcpStorageService` | `gcp-storage.service.ts` | Google Cloud Storage operations (upload, delete, download, signed URLs) |
| `GoogleCalendarService` | `google-calendar.service.ts` | Full Google Calendar OAuth: auth, token exchange, availability checking, reservation creation |
| `I18nService` | `i18n.service.ts` | Internationalization with dot-notation keys and `{{arg}}` interpolation |
| `LlmConfigService` | `llm-config.service.ts` | Central LLM config (BYOK). Hierarchical override resolution: conversation → inbox → business → tenant → default |
| `RateLimiterService` | `rate-limiter.service.ts` | Channel-agnostic rate limiting (fixed/sliding window, per-resource, per-tenant) |
| `TenantService` | `tenant.service.ts` | Multi-tenant management with user assignment, caching, subscription limits |
| `VectorEmbeddingService` | `vector-embedding.service.ts` | Vector embeddings via Google Gemini (`gemini-embedding-001`) |
| `VoiceTranscriptService` | `voice-transcript.service.ts` | Voice call transcript storage and querying |
| `CrossTenantAnalyticalEventService` | `cross-tenant-analytical-event.service.ts` | Cross-tenant analytics events (signups, business creation, API key creation) |
| `CrossTenantAnalyticalEventNotificationService` | `cross-tenant-analytical-event-notification.service.ts` | Delivers analytics notifications to native inbox conversations |

## Assistants

### Chatbot Pipeline

The main orchestrator is `UnifiedChatbotService` which runs a **5-phase pipeline**:

```
Incoming Message
    │
    ▼
Phase 1: Order Extraction (LLM-based)
    Extracts structured order parameters from conversation history
    │
    ▼
Phase 2: Deterministic Router (pre-AI)
    Executes conditional routing logic before AI agent runs
    Actions: send_message, update_state, handover, short_circuit
    │
    ▼
Phase 3: AI Agent (LLM)
    Generates customer-facing response with skills + tools
    │
    ▼
Phase 4: Deterministic Callbacks (post-AI)
    Executes post-AI actions: update_state, notify, set attributes
    │
    ▼
Phase 5: After-Run Effects
    State persistence, attachment delivery, observability recording
```

### Pipeline Helper Services

| Service | Phase | Purpose |
|---------|-------|---------|
| `ChatbotPipelineSetupService` | Setup | Validates business, resolves LLM config, resolves adapter, builds run context |
| `ChatbotAdapterRegistryService` | Setup | Maps channel types to adapter instances |
| `OrderExtractionPhaseService` | Phase 1 | LLM-based order parameter extraction from conversation |
| `DeterministicRouterExecutorService` | Phase 2 | Executes pre-AI router skill code via `DynamicRunnerService` |
| `AgentExecutionService` | Phase 3 | Executes LLM agent via `LangchainChatSkilledSalesAgentService` |
| `DeterministicCallbackExecutorService` | Phase 4 | Executes post-AI callback skill code via `DynamicRunnerService` |
| `AttachmentSendingService` | Phase 5 | Sends attachment files to conversations |
| `ConversationStateService` | State | Manages per-conversation state (order params, quotations, sent attachments) |
| `PipelineRunRecorderService` | Observability | Records each pipeline phase with timing, inputs, outputs, errors |
| `SilentSuggestionService` | Utility | Generates silent AI suggestions without sending to customer |

### Inbox Adapters

| Adapter | Channel | Capabilities |
|---------|---------|-------------|
| `TelegramChatAdapter` | Telegram | handover, systemLog, privateNotes, statusChange |
| `FacebookChatAdapter` | Facebook Messenger | handover, systemLog, privateNotes, statusChange |
| `ChatwootChatAdapter` | Chatwoot bridge | All capabilities disabled (delegates to Chatwoot) |
| `StatelessApiAdapter` | REST API | conversationState only (responses via HTTP) |
| `LivekitVoiceAdapter` | LiveKit voice | Voice-specific (transcript, VAD, call disconnect) |

### Skill Management

| Service | Purpose |
|---------|---------|
| `SkillsService` | Loads skill files from codebase generations |
| `SkillScaffoldService` | Creates initial skill scaffolding for new businesses (industry-specific templates) |
| `SalesAssistantSkillBuilderLangChainProtocolService` | Manages skill builder agent: WebSocket streaming, thread lifecycle, agent invocation, HITL approval |

### Simulations

| Scenario | Description |
|----------|-------------|
| `query-offerings` | Simple read-only query (reasoning → tool call → response) |
| `add-offering` | Full write flow (read → edit → codegen subagent → validate) |
| `human-in-the-loop` | Approval gate workflow (propose → pause → confirm → execute) |
| `error-and-exceptions` | Error handling (tool error → subagent failure → recovery) |

### Management Assistant

`ManagementBusinessAssistantChatbot` — separate from the sales assistant. Handles receipt OCR, financial summaries, category breakdowns, AI-powered receipt modification, and Chatwoot commands.

## Businesses

| Service | Purpose |
|---------|---------|
| `BusinessesService` | Business entity CRUD with country defaults, skill scaffolding, analytical events |
| `BusinessEntityReceiptsService` | Receipt OCR processing, CRUD, daily/monthly summaries by currency, category summaries |
| `BusinessEntityAttachmentsService` | File attachment management: GCP upload, image previews, OCR extraction |
| `SocialMediaScraperService` | Scrapes public data from Facebook, Instagram, TikTok business pages |

## Omnichannel

### Shared Infrastructure

| Service | Purpose |
|---------|---------|
| `OmnichannelMessageAttachmentsService` | Channel-agnostic attachment processing: download, validate, OCR, metadata extraction |
| `IdempotencyService` | Prevents duplicate webhook event processing (in-memory, 24h TTL) |
| `UnifiedEventQueueService` | Priority event queue with retry, per-conversation serialization, concurrent processing |
| `UnifiedDLQService` | Dead Letter Queue for permanently failed events (retry, discard, stats, alerting) |
| `ConversationTaskQueueService` | Per-conversation sequential task queue with AbortController cancellation |
| `AttachmentDescriptionFallbackService` | Generates fallback text descriptions for attachments without text content |

### Channel Implementations

Each channel follows: **SDK Service** → **Webhook Receiver** → **Conversation Workflow** → **Channel Lifecycle**.

| Channel | SDK | Webhook | Workflow | Lifecycle |
|---------|-----|---------|----------|-----------|
| Facebook | `FacebookSdkService` | `FacebookWebhookReceiverService` | `FacebookConversationWorkflowService` | `FacebookChannelLifecycleService` |
| Telegram | `TelegramSdkService` | `TelegramWebhookReceiverService` | `TelegramConversationWorkflowService` | `TelegramChannelLifecycleService` |
| Chatwoot | `ChatwootOperationsService` | `ChatwootWebhookProcessorService` | (via ChatwootMessageService) | `ExternalChatwootService` |
| LiveKit Voice | `LivekitService` | — | `LivekitVoiceAdapter` | `LivekitAgentServerService` |

### Event Flow

```
Webhook → WebhookReceiver → Idempotency check → Rate limit
    → UnifiedEventQueue → Handler → ConversationWorkflow
        → Store message + Trigger AI → (on failure) UnifiedDLQ
```

## Observability

| Service | Purpose |
|---------|---------|
| `LangchainObservabilityService` | Maps LangChainRunDoc to LLMRunResponse, derives LLM config from run metadata |
| `PipelineRunRecorderService` | Records each pipeline phase (order extraction → router → AI → callbacks → after-run) with timing |
| `createMongoDBLangChainTracer` | Factory: returns `LangChainTracer` backed by `MongoDBLangSmithClient` (implements `LangSmithTracingClientInterface`) |

## Onboarding

`OnboardingService` — orchestrates 6-step tenant onboarding:

1. BYOK credential creation
2. Business entity creation
3. Skills scaffolding (industry-specific)
4. Social media scraping
5. API key creation
6. Bot deployment

## Dependencies

### External Services
- **MongoDB** — Primary data store
- **Google Cloud Storage** — File attachment storage
- **Google Calendar API** — Availability checking, reservation creation
- **Google Gemini** — Vector embeddings
- **Facebook Graph API** — Messenger channel
- **Telegram Bot API** — Telegram channel
- **Chatwoot API** — Omnichannel bridge
- **LiveKit** — Voice channel
- **LangChain** — LLM abstraction, agent creation, tracing

### Internal Dependencies
- `ai-agents/chat-reply-deepagent/` — Sales agent skills, prompt builder, LiveKit voice agent
- `ai-agents/sales-assistant-skill-builder/` — Skill builder deep agent, intent classifier, file backend
- `ai-agents/ocr/` — Receipt and image OCR agents
- `schemas/` — Zod validation schemas
- `models/` — MongoDB document types
- `config/` — Database connection, environment config
- `i18n/` — Translation files
