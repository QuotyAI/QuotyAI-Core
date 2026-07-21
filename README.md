# @quotyai/core

**QuotyAI Core** — The open-source business logic library powering QuotyAI's AI sales assistant platform.

This package contains the core business logic, schemas, AI agents, services, and data models that drive QuotyAI. It is designed to be framework-agnostic — the HTTP/API layer (Hono routes, middleware, server entry) remains separate, so you can integrate the business logic into any Node.js/Bun backend framework.

## Business Context

QuotyAI is a **deterministic sales AI omnichannel platform** with a built-in coding agent. Unlike generic LLM chatbots that hallucinate pricing and business rules, QuotyAI generates actual executable TypeScript business logic (pricing formulas, order validation, scheduling functions) from natural language — delivering 100% consistent, auditable results.

This `@quotyai/core` package is where all that business logic lives. It powers:

- **Deterministic pricing** — AI-generated TypeScript pricing functions with zero hallucinations and full audit trails
- **Omnichannel sales conversations** — Real-time text (Chatwoot, Facebook, Telegram) and voice (LiveKit) agents with pluggable skills
- **Knowledge base management** — Owner-facing skill builder that lets businesses define offerings, pricing rules, and workflows
- **Industry-specific automation** — Not generic "open→resolved" workflows, but real business operations like reservation scheduling, order validation, and quote generation

The platform targets **small businesses and solo entrepreneurs** (cafes, homestays, cleaning services, salons) at $50/month, collapsing the traditional "owner → analyst → developer" chain into a single AI-driven step.

## What's Included

| Module | Description |
|--------|-------------|
| `ai-agents/` | LangChain-based AI agents — the core intelligence of the platform: |
| | ↳ `chat-reply-deepagent/` — Customer-facing sales agent (text + voice) — [README](./src/ai-agents/chat-reply-deepagent/README.md) |
| | ↳ `sales-assistant-skill-builder/` — Owner-facing skill builder agent — [README](./src/ai-agents/sales-assistant-skill-builder/README.md) |
| | ↳ `ocr/` — OCR agent |
| | ↳ `receipts/` — Receipt processing agent |
| | ↳ `playground/` — Agent playground |
| `services/` | Business logic services (tenants, businesses, dialogs, assistants, AI agents, omnichannel) |
| `schemas/` | Zod validation schemas for all domain objects |
| `models/` | MongoDB/MongoDB-compatible data model TypeScript types |
| `auth/` | Auth provider interfaces (no concrete implementations with secrets) |
| `config/` | Environment configuration helpers and database connection |
| `utils/` | Utility functions |
| `i18n/` | Internationalization (English, Vietnamese) |
| `chatwoot/` | Chatwoot API client SDK |

## What's NOT Included (stays private)

The following are excluded from this open-source repository to preserve commercial viability for a future SaaS product:

- **Frontend** — Angular 21 admin dashboard, customer-facing UI, analytics
- **HTTP Routes** — Hono route handlers with request/response serialization
- **Middleware** — Auth verification, tenant resolution, webhook auth
- **Auth Implementations** — Firebase Admin SDK setup, API token hashing
- **Server Entry** — `index.ts` server bootstrap
- **Infrastructure** — Docker configs, CI/CD, deployment scripts
- **Proprietary Integrations** — Payment processing, advanced analytics, billing

## Usage

```typescript
import { TenantService, DialogsService } from '@quotyai/core';
import { connectToDatabase } from '@quotyai/core/config';
import { z } from 'zod';
import { BusinessEntitySchema } from '@quotyai/core/schemas/businesses';
```

### With DI (tsyringe)

```typescript
import 'reflect-metadata';
import { container } from 'tsyringe';
import { connectToDatabase, QuotyAIMongoDb } from '@quotyai/core/config';

const db = await connectToDatabase();
container.registerInstance(QuotyAIMongoDb, db);

const tenantService = container.resolve(TenantService);
```

### Standalone (without DI)

```typescript
import { connectToDatabase, QuotyAIMongoDb } from '@quotyai/core/config';
import { BusinessesService } from '@quotyai/core/services';

const db = await connectToDatabase();
const businessesService = new BusinessesService(db, /* ...deps */);
```

## Requirements

- **Runtime**: Node.js ≥ 20 or Bun ≥ 1.2
- **Database**: MongoDB ≥ 7.0 (with Atlas Vector Search for AI features)
- **TypeScript**: ≥ 5.0 (decorators enabled for DI)

## Environment Variables

```
# Required
MONGODB_URI=mongodb+srv://...

# AI Providers (optional, for AI agent functionality)
OPENAI_API_KEY=sk-...
GOOGLE_GENAI_API_KEY=...
```

## Development

```bash
# From the monorepo root
cd packages/core

# Install dependencies
npm install

# Build
npm run build

# Check types
npm run check
```

## For Developers: LangChain Deep Agents

This codebase uses **LangChain deepagents** in production configuration. If you're building advanced multi-agent systems with LangChain, study the agent implementations here as real-world reference:

- **`ai-agents/sales-assistant-skill-builder/`** — Two-tier deep agent with main orchestrator + codegen subagent, path-based security, automatic versioning, dependency cascade ordering, and human-in-the-loop via LangGraph interrupts
- **`ai-agents/chat-reply-deepagent/`** — Pluggable skill/tool architecture with conditional activation, dual-format tools (LangChain + LiveKit), agent-in-a-tool pattern for order extraction, and channel-aware context dispatch

Key patterns demonstrated:
- `createDeepAgent()` with subagent registration and interrupt policies
- `BackendProtocolV2` implementation for virtual filesystem over MongoDB
- `@langchain/quickjs` code interpreter middleware for deterministic orchestration
- Structured output with `withStructuredOutput()` and Zod schemas
- Multi-model fallback chains
- Observable agent tracing with OpenTelemetry

## License

Business Source License 1.1 (BSL 1.1) — see [LICENSE](./LICENSE) for details. Converts to GPL v2.0+ on 2030-01-01.
