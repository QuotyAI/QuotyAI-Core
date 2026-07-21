# @quotyai/core

**QuotyAI Core** — The open-source business logic library powering QuotyAI's AI sales assistant platform.

This package contains the core business logic, schemas, AI agents, services, and data models that drive QuotyAI. It is designed to be framework-agnostic — the HTTP/API layer (Hono routes, middleware, server entry) remains separate, so you can integrate the business logic into any Node.js/Bun backend framework.

## What's Included

| Module | Description |
|--------|-------------|
| `services/` | Business logic services (tenants, businesses, dialogs, assistants, AI agents, omnichannel) |
| `schemas/` | Zod validation schemas for all domain objects |
| `ai-agents/` | LangChain-based AI agents — each with its own README: |
| | ↳ `chat-reply-deepagent/` — Customer-facing sales agent (text + voice) — [README](./src/ai-agents/chat-reply-deepagent/README.md) |
| | ↳ `sales-assistant-skill-builder/` — Owner-facing skill builder agent — [README](./src/ai-agents/sales-assistant-skill-builder/README.md) |
| | ↳ `ocr/` — OCR agent |
| | ↳ `receipts/` — Receipt processing agent |
| | ↳ `playground/` — Agent playground |
| `models/` | MongoDB/MongoDB-compatible data model TypeScript types |
| `auth/` | Auth provider interfaces (no concrete implementations with secrets) |
| `config/` | Environment configuration helpers and database connection |
| `utils/` | Utility functions |
| `i18n/` | Internationalization (English, Vietnamese) |
| `chatwoot/` | Chatwoot API client SDK |

## What's NOT Included (stays private)

- **HTTP Routes** — Hono route handlers with request/response serialization
- **Middleware** — Auth verification, tenant resolution, webhook auth
- **Auth Implementations** — Firebase Admin SDK setup, API token hashing
- **Server Entry** — `index.ts` server bootstrap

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

## License

Business Source License 1.1 (BSL 1.1) — see [LICENSE](./LICENSE) for details. Converts to GPL v2.0+ on 2030-01-01.
