# Chat Reply Deep Agent

Customer-facing sales agent that handles real-time conversations across text (Chatwoot, Facebook, Telegram, API) and voice (LiveKit) channels. Uses a pluggable skill/tool architecture where each skill self-determines activation based on business configuration and provides both prompt instructions and executable tools.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     Incoming Message/Voice                      │
└──────────────────────────┬──────────────────────────────────────┘
                           │
          ┌────────────────┴────────────────┐
          ▼                                 ▼
┌─────────────────────┐          ┌─────────────────────────┐
│  LangChain Chat     │          │  LiveKit Voice          │
│  Agent              │          │  Agent                  │
│  (text channels)    │          │  (voice channel)        │
└────────┬────────────┘          └────────┬────────────────┘
         │                                │
         └───────────┬────────────────────┘
                     ▼
         ┌───────────────────────┐
         │  SkillsDirectory      │
         │  Service              │
         │  (skill registry)     │
         └───────────┬───────────┘
                     │
    ┌────────┬───────┼───────┬────────┬──────────┬──────────┐
    ▼        ▼       ▼       ▼        ▼          ▼          ▼
┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐
│Quote │ │Sched │ │Order │ │Offer │ │FAQ   │ │Attach│ │Hand  │
│Skill │ │Skill │ │Skill │ │Skill │ │Skill │ │Skill │ │over  │
└──────┘ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘
```

### Two Agent Paths

| Path | File | Framework | Channels |
|------|------|-----------|----------|
| Text/Chat | `ai-langchain-chat-skilled-sales.agent.ts` | LangChain `createAgent()` | Chatwoot, Facebook, Telegram, stateless API |
| Voice | `ai-livekit-voice-skilled-sales.agent.ts` | LiveKit `voice.Agent` | LiveKit voice sessions |

## Directory Structure

```
chat-reply-deepagent/
├── ai-langchain-chat-skilled-sales.agent.ts    # Text/chat agent (LangChain)
├── ai-livekit-voice-skilled-sales.agent.ts      # Voice agent (LiveKit)
│
├── ai-agents-in-tools/
│   └── ai-order-input-extraction-from-dialog.agent.ts  # Sub-agent for order extraction
│
├── livekit-helpers/
│   ├── transcript-handler.ts          # Live transcript capture & streaming
│   ├── rpc-handler.ts                 # Frontend ↔ agent RPC control plane
│   ├── language-helpers.ts            # Voice language utilities
│   └── conversation-metrics.ts        # Real-time conversation metrics
│
├── prompt-components/
│   ├── sales-agent-prompt.builder.ts  # System + human prompt composition
│   ├── industry-prompt.component.ts   # Industry-specific guidelines
│   └── tone-prompt.component.ts       # Tone, pitch, handover config
│
└── sales-skills/
    ├── base-skill.abstract.ts                 # Skill interface + abstract base
    ├── sales-skill-channel-contexts.interfaces.ts # Shared context types
    ├── sales-skills-tools.constants.ts        # Tool name constants
    ├── skills-directory.service.ts            # Skill registry & orchestrator
    ├── simplified-order-input-tools.handler.ts # Auto-extract order input for tools
    ├── quotation.skill.ts                     # Pricing/quotation skill
    ├── pricing.handler.ts                     # Low-level pricing execution
    ├── scheduling.skill.ts                    # Calendar availability skill
    ├── calendar.handler.ts                    # Google Calendar integration
    ├── order.skill.ts                         # Order finalization skill
    ├── offerings.skill.ts                     # Product/service catalog skill
    ├── faq-facts.skill.ts                     # FAQ/knowledge base skill
    ├── attachment.skill.ts                    # File attachment skill
    ├── handover.skill.ts                      # Human handoff skill
    ├── chatwoot-handover.handler.ts           # Chatwoot handover execution
    ├── native-inbox-handover.handler.ts       # Facebook/Telegram handover
    └── curated-examples.skills.ts             # Few-shot dialog examples
```

## Core Components

### Agents

#### LangChain Chat Agent (`ai-langchain-chat-skilled-sales.agent.ts`)

The primary text-based agent. Orchestrates the full conversation pipeline:

1. Aggregates instructions from all active skills via `SkillsDirectoryService`
2. Collects LangChain tools from all active skills
3. Builds system prompt via `SalesAgentPromptBuilder`
4. Builds human prompt from conversation history
5. Creates LangChain agent with optional model fallback
6. Invokes agent and returns structured response

Returns `CustomerAssistantResponse` with `aiMessages`, `attachmentsInstructionsIdsToSend`, and `llmRunId`.

#### LiveKit Voice Agent (`ai-livekit-voice-skilled-sales.agent.ts`)

Extends `voice.Agent<ISkilledAgentRunContext>` for real-time voice conversations. Handles:
- Welcome messages (multilingual)
- User speech transcription capture
- Agent speech tracking
- Conversation metrics
- Integration with `TranscriptHandler` and `RpcHandler`

### Order Input Extraction Sub-Agent (`ai-agents-in-tools/`)

`AiOrderInputExtractionFromDialogAgentService` — an "agent-in-a-tool" that extracts structured order parameters from conversation history. Uses `withStructuredOutput()` with the business's order JSON schema for schema-compliant extraction.

Called transparently by `SimplifiedOrderInputToolsHandler` before tool execution.

## Skill/Tool Architecture

Each skill implements `BaseSkillAbstract` and provides:

| Method | Purpose |
|--------|---------|
| `isActive(context)` | Whether this skill is active for the current context |
| `getInstructions(context)` | System prompt instructions to inject |
| `getLangchainTools(context)` | LangChain `StructuredTool[]` for chat |
| `getLivekitTools(context)` | LiveKit `llm.Tool[]` for voice |

### Skills Directory

| Skill | Tools | Activation | Channels |
|-------|-------|------------|----------|
| `QuotationSkill` | `calculateTotal` | `canQuote` enabled + pricing code + order schema | Chat + Voice |
| `SchedulingSkill` | `checkAvailability` | Google Calendar integration + `checkExternalAvailability` enabled + scheduling code | Chat + Voice |
| `OrderSkill` | `canOrder`, `confirmOrder` | Always active (tools conditionally provided) | Chat + Voice |
| `OfferingsSkill` | `getAvailableOfferings` | Offerings schema exists | Chat + Voice |
| `FaqFactsSkill` | `getFAQFacts` | Always active | Chat + Voice |
| `AttachmentSkill` | `sendAttachments` | Chat channels + unsent attachments available | Chat only |
| `HandoverSkill` | `handoverRequest` | All channels except LiveKit voice | Chat only |
| `CuratedExamplesSkill` | `getCuratedExamples` | Chat channels + curated examples exist | Chat only |

### Order Input Extraction Pipeline

```
Customer dialog
    → AiOrderInputExtractionFromDialogAgent (sub-agent)
        → Structured order parameters
            → SimplifiedOrderInputToolsHandler (auto-injects into tools)
                → QuotationSkill, SchedulingSkill, OrderSkill
```

Tools wrapped by `SimplifiedOrderInputToolsHandler` receive pre-extracted order data transparently, with caching to avoid redundant extraction.

## Prompt Construction

```
SalesAgentPromptBuilder.buildSystemPrompt()
  ├── Role definition
  ├── Human impersonation mode
  ├── Pitch intensity instructions (tone-prompt.component.ts)
  ├── Handover sensitivity instructions (tone-prompt.component.ts)
  ├── Company information (name, industry, currency)
  ├── Current date/time with timezone
  ├── Industry-specific guidelines (industry-prompt.component.ts)
  ├── Skills instructions (from all active skills)
  └── Interaction strategy (voice vs. chat, with tone properties)

SalesAgentPromptBuilder.buildHumanPrompt()
  ├── Language preference
  ├── Customer profile (name)
  ├── Current progress/state (latest quote result)
  ├── Full conversation history (USER: ... / ASSISTANT: ...)
  └── Voice mode instructions (if applicable)
```

### Industry Guidelines

`IndustryPromptComponent` maps business industries to behavioral instructions:

| Category | Industries | Guidelines |
|----------|-----------|------------|
| Dining & Hospitality | CAFES, RESTAURANTS | Food/service recommendations |
| Stays & Travel | HOMESTAY, HOTELS | Booking/check-in guidance |
| Home & Repair | CLEANING_SERVICES, PLUMBING, ELECTRICAL_SERVICES | Service explanation patterns |
| Wellness & Self-Care | HAIR_SALONS, SPA_SERVICES, BEAUTY_SALONS | Treatment suggestion patterns |

### Tone Configuration

Three orthogonal dimensions via `tone-prompt.component.ts`:

- **Tone**: FRIENDLY or PROFESSIONAL (persona, strategy style, industry guidelines)
- **Pitch Intensity**: PASSIVE, NORMAL, or AGGRESSIVE
- **Handover Sensitivity**: DEFAULT, EAGER_ESCALATION, or LESS_ESCALATIONS

## LiveKit Voice Helpers

| Module | Purpose |
|--------|---------|
| `TranscriptHandler` | Captures user/agent speech, stores in DB, streams to frontend via LiveKit data messages |
| `RpcHandler` | Registers RPC methods for frontend control: get status, set language, interrupt, send text, ping |
| `ConversationMetrics` | Tracks turns, errors, response times, word counts, language switches, interruptions |
| `language-helpers.ts` | Language parsing, validation, display names, config retrieval |

## Channel-Aware Architecture

The system is channel-agnostic at the skill level via `ISkilledAgentRunContext.channelContext`:

| Channel | Context Type | Handover Handler | Notes |
|---------|-------------|-----------------|-------|
| Chatwoot | `IChatwootChannelContext` | `ChatwootHandoverHandler` | Opens conversation, saves private note, notifies receivers |
| Facebook | `IFacebookChannelContext` | `NativeInboxHandoverHandler` | Updates handover state, stores system message |
| Telegram | `ITelegramChannelContext` | `NativeInboxHandoverHandler` | Same as Facebook |
| Stateless API | `IStatelessApiChannelContext` | N/A | Standard chat path |
| LiveKit Voice | `IVoiceChannelContext` | N/A (no voice handover) | Uses `TranscriptHandler`, `RpcHandler`, `ConversationMetrics` |

Skills conditionally exclude tools per channel (e.g., `AttachmentSkill` and `HandoverSkill` are chat-only).

## Dependencies

- `@langchain/core` (LLM abstraction, tools, structured output)
- `@langchain/agents` (LangChain agent creation)
- `@livekit/agents` (LiveKit voice agent framework)
- `livekit-client` (LiveKit room/data publishing)
- `tsyringe` (dependency injection)
- `DynamicRunnerService` (executes generated pricing/scheduling code)
- `SkillsService` (loads skill files from storage)
- `GoogleCalendarService` (calendar availability & reservations)
- `ChatwootMessageService` / `ChatwootInboxBridgeService` (Chatwoot integration)
- `UnifiedNativeInboxConversationService` (Facebook/Telegram integration)
- `DialogsService` (curated dialog examples, semantic search)
- `LangchainObservabilityService` (tracing)
