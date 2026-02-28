# Architecture Decisions

> Every file in this repo is a deliberate decision.
> This document maps each decision to the question it is intended to answer.
> The questions were defined upfront to guide the design and ensure each choice had a clear purpose.
---

## Table of Contents

- [Project Overview](#project-overview)
- [Architecture & System Design](#architecture--system-design)
- [Node.js / Backend Deep Dive](#nodejs--backend-deep-dive)
- [TypeScript](#typescript)
- [File-by-File Decision Map](#file-by-file-decision-map)

---

## Project Overview

```
src/
├── index.ts                          # Entry point, graceful shutdown
├── app.ts                            # Express factory, middleware pipeline
├── container.ts                      # DI container (composition root)
├── config/
│   └── env.ts                        # Zod-validated environment config
├── types/
│   ├── common.types.ts               # Branded types, utility types, generics
│   ├── user.types.ts                 # User domain model lifecycle types
│   ├── auth.types.ts                 # JWT payload types
│   ├── express.d.ts                  # Express augmentation (declaration merging)
│   └── index.ts                      # Barrel export (shared types entry point)
├── middleware/
│   ├── auth.middleware.ts            # JWT verify + RBAC authorization
│   ├── correlation-id.middleware.ts  # Request tracing across services
│   ├── tenant.middleware.ts          # Multi-tenant context isolation
│   ├── rate-limit.middleware.ts      # Tiered rate limiting
│   ├── validate.middleware.ts        # Zod schema validation at boundary
│   ├── logger.middleware.ts          # Structured logging (Pino)
│   └── error-handler.middleware.ts   # Centralized error handling
├── controllers/                      # Thin HTTP layer (no business logic)
├── services/                         # Framework-agnostic business logic
│   ├── cache.service.ts              # Cache abstraction (in-memory / Redis)
│   ├── event-bus.service.ts          # In-process pub/sub
│   └── worker.service.ts            # Worker thread pool for CPU tasks
├── repositories/
│   ├── base.repository.ts           # Generic repository interface
│   └── user.repository.ts           # In-memory implementation (swappable)
├── routes/
│   ├── v1/                           # API v1 routes
│   │   ├── events.routes.ts         # SSE real-time endpoint
│   │   └── ...
│   └── v2/                           # API v2 routes (versioning demo)
│       └── user.routes.ts           # Enriched response, HATEOAS links
├── jobs/
│   ├── queue.ts                      # Background job queue with retry
│   └── handlers/                     # Individual job implementations
├── workers/
│   └── hash.worker.ts               # CPU-intensive work off main thread
└── __tests__/                        # Node.js built-in test runner
```

---

## Architecture & System Design

### "How would you design a scalable Node.js backend from scratch?"

**See:** `src/app.ts`, `src/container.ts`, entire `src/` structure

- **Layered architecture**: Controller → Service → Repository
- Each layer has a single responsibility and depends only on the layer below
- **DI container** (`container.ts`): explicit wiring, no magic decorators
- **Factory pattern** (`createApp()`): testable without binding ports
- **Config validation at startup** (`config/env.ts`): fail fast, not at runtime

### "How do you structure a large TypeScript monorepo?"

**See:** `src/types/index.ts` (barrel export)

- Types are in a dedicated `types/` directory — extractable to `@org/types` package
- Barrel export (`index.ts`) provides a single import path
- In a monorepo: this becomes a shared package that frontend and backend both import
- Path aliases (`@/*`) configured in tsconfig for clean imports

### "How do you handle microservices vs monolith decisions?"

**See:** `ARCHITECTURE.md` (this file), service layer design

- **This repo is a modular monolith** — the right starting point for most projects
- Services are decoupled (no cross-service imports) — they communicate via the event bus
- **When to split**: when a service needs independent scaling, different deployment cadence, or a different tech stack
- The repository pattern means each service can have its own DB without code changes
- Event bus → Redis Pub/Sub → Message broker: clear scaling path documented in code comments

### "How do you design API versioning in production?"

**See:** `src/routes/v1/`, `src/routes/v2/user.routes.ts`

- **URL path versioning** (`/api/v1/`, `/api/v2/`): industry standard, explicit
- v1 and v2 coexist — clients migrate at their own pace
- Both versions share the same service layer — only presentation differs
- v2 adds `displayName`, `_links` (HATEOAS), and `_meta` — all additive changes
- Backward compatibility rules documented in `v2/user.routes.ts`

### "How do you ensure backward compatibility between frontend and backend?"

**See:** `src/types/index.ts`, `src/routes/v2/user.routes.ts`

- **Shared types**: `types/` barrel export is the contract between FE and BE
- **Additive-only changes**: never remove fields, never change types
- **Versioning**: breaking changes go in a new API version
- **Pagination envelope**: consistent `{ status, data, pagination }` shape
- TypeScript compiler catches type mismatches at build time

### "How would you design real-time features (WebSockets, SSE)?"

**See:** `src/routes/v1/events.routes.ts`

- **SSE for server→client push**: simpler than WebSockets for one-way data
- Technology comparison table in the source file
- Heartbeat mechanism to detect stale connections
- Cleanup on client disconnect (memory leak prevention)
- Scaling path: in-memory → Redis Pub/Sub → dedicated WebSocket service

### "How do you handle distributed caching?"

**See:** `src/services/cache.service.ts`

- **Interface-based**: swap in-memory for Redis without changing business logic
- **Cache-aside pattern** (`getOrSet`): check cache → miss → compute → store
- **TTL-based expiration**: prevents stale data and unbounded memory growth
- **Prefix invalidation**: invalidate all user-related cache entries at once
- **L1/L2 architecture** documented: in-process memory + shared Redis
- Periodic cleanup sweep prevents memory leaks

### "How do you implement rate limiting?"

**See:** `src/middleware/rate-limit.middleware.ts`

- **Tiered limits**: general API (100/15min) vs auth endpoints (5 failed/15min)
- `skipSuccessfulRequests` on auth: only penalizes brute-force attempts
- Standard `RateLimit-*` headers (IETF draft-6)
- Scaling: in-memory → Redis store (`rate-limit-redis`) for multi-instance
- Can also be done at the API gateway layer (Kong, AWS API Gateway)

### "How do you handle authentication & authorization at scale?"

**See:** `src/middleware/auth.middleware.ts`, `src/services/auth.service.ts`

- **Stateless JWT**: no session store, scales horizontally
- **Access + Refresh token pattern**: short-lived access (15m), long-lived refresh (7d)
- **Constant-time comparison**: prevents timing attacks on login
- **Generic error messages**: "Invalid email or password" prevents user enumeration
- **RBAC middleware**: `authorize('admin')` composable with any route
- **Token revocation path**: Redis blacklist (documented, not implemented for minimal demo)

### "How would you design a multi-tenant SaaS app?"

**See:** `src/middleware/tenant.middleware.ts`, `src/types/common.types.ts`

- **Header-based tenant identification** (`X-Tenant-ID`)
- Three strategies compared in source: shared DB, schema-per-tenant, DB-per-tenant
- `TenantId` is a branded type — can't accidentally mix with `UserId`
- Opt-in via `MULTI_TENANT_ENABLED` env var
- Repository layer would add `WHERE tenant_id = ?` to every query

---

## Node.js / Backend Deep Dive

### "Explain the Node.js event loop"

**See:** `src/utils/async-utils.ts` (ASCII diagram in comments)

- Event loop phases diagram included in source
- I/O-bound vs CPU-bound decisions documented
- `withTimeout()` uses `Promise.race` — demonstrates event loop awareness
- `parallelLimit()` shows bounded concurrency without overloading

### "How do you handle CPU-intensive tasks in Node?"

**See:** `src/services/worker.service.ts`, `src/workers/hash.worker.ts`

- **Worker Threads** for CPU-bound work (bcrypt hashing)
- Pool pattern: reuse workers, queue tasks when all busy
- Comparison table: Worker Threads vs Child Process vs Cluster vs external service
- Each worker has its own V8 isolate (~5-10MB overhead per worker)
- Pool size defaults to CPU count - 1

### "How do you prevent memory leaks?"

**See:** Multiple files — this is a cross-cutting concern

- Cache service: TTL-based expiration + periodic cleanup sweep
- SSE: remove subscriber on client disconnect
- Event bus: `setMaxListeners(20)` warns about listener leaks
- Worker pool: terminate workers on shutdown
- `setInterval.unref()`: don't prevent process exit
- Health check exposes `process.memoryUsage()` for monitoring

### "What's your approach to logging and observability?"

**See:** `src/middleware/logger.middleware.ts`, `src/middleware/correlation-id.middleware.ts`

- **Pino**: structured JSON logs, 5x faster than Winston
- **Correlation IDs**: trace requests across logs, services, external calls
- **Redaction**: passwords and tokens automatically scrubbed from logs
- **Request logging**: method, URL, status, duration, IP for every request
- Production: JSON to stdout → log shipper → Elasticsearch/Datadog

### "How do you structure error handling in production APIs?"

**See:** `src/utils/errors.ts`, `src/middleware/error-handler.middleware.ts`

- Custom error hierarchy: `AppError → NotFoundError, ConflictError, ...`
- `isOperational` flag: distinguishes expected errors from programming bugs
- **Throw anywhere, handle once**: services throw, error middleware catches
- Production: never leak stack traces or internal details to clients
- `asyncHandler`: wraps async routes to forward promise rejections

### "REST vs GraphQL — when and why?"

**This repo demonstrates REST because:**
- Simpler to reason about and cache (HTTP caching, CDN-friendly)
- Better for public APIs where discoverability matters
- v2 routes add HATEOAS links for API navigation
- **When to use GraphQL**: complex relational data, mobile clients that need fewer round trips, rapid frontend iteration

### "How do you secure an Express app?"

**See:** `src/app.ts` (middleware pipeline), multiple middleware files

1. **Helmet**: secure HTTP headers (CSP, HSTS, X-Frame-Options)
2. **CORS**: explicit origin allowlist, not `*`
3. **Rate limiting**: tiered per endpoint type
4. **Input validation**: Zod schemas on every route
5. **JWT auth**: stateless, short-lived tokens
6. **RBAC**: role-based authorization middleware
7. **Error handling**: never leak internals in production
8. **Body limit**: `10mb` cap prevents payload abuse
9. **Parameterized queries**: repository layer (SQL injection prevention)
10. **Secret management**: env vars validated at startup, never hardcoded

### "How do you manage environment configs across environments?"

**See:** `src/config/env.ts`, `.env.example`

- **Zod validation at startup**: crash immediately if config is invalid
- `.env.example` documents every variable (committed to git)
- `.env` has actual values (git-ignored)
- `DeepReadonly` config object: impossible to mutate at runtime
- Typed config: `config.jwt.secret` not `process.env.JWT_SECRET!`
- CI/CD: inject via secrets manager (Vault, AWS SSM, GCP Secret Manager)

### "How do you implement background jobs?"

**See:** `src/jobs/queue.ts`, `src/jobs/handlers/email.job.ts`

- In-process FIFO queue with retry and exponential backoff
- Handler registration pattern: type-safe, extensible
- Event bus integration: job lifecycle events (completed/failed)
- Scaling path: in-memory → BullMQ (Redis) → RabbitMQ/SQS/Kafka

### "How do you handle database migrations safely?"

**See:** `src/repositories/user.repository.ts` (comments), `src/jobs/queue.ts` (comments)

- **Expand-and-contract** strategy documented:
  1. Add new column (backward compatible)
  2. Migrate data
  3. Drop old column
- Run migrations BEFORE deploying new code
- Every migration is versioned and idempotent
- Tools: knex, TypeORM migrations, Flyway
- In-memory repo can be swapped for a real DB by implementing the same interface

---

## TypeScript

### "How do you design scalable type systems?"

**See:** `src/types/common.types.ts`, `src/types/user.types.ts`

- Branded types prevent ID mix-ups (`UserId` vs `TenantId` vs `CorrelationId`)
- Separate types per lifecycle stage: `CreateUserDTO → UserEntity → User`
- TypeScript enforces that passwords never leak to the API layer

### "Difference between interface and type?"

**See:** `src/types/user.types.ts`, `src/types/common.types.ts`

- **`interface`**: object shapes (User, UserEntity) — supports declaration merging, better error messages
- **`type`**: unions, aliases, mapped types (`User = Omit<UserEntity, 'password'>`)
- Express augmentation uses declaration merging (only works with interfaces)

### "What are generics and when do you use them?"

**See:** `src/repositories/base.repository.ts`, `src/types/common.types.ts`, `src/services/cache.service.ts`

- `IRepository<TEntity, TId, TCreate>`: generic repository interface
- `Brand<T, B>`: generic branded type factory
- `PaginatedResult<T>`: generic pagination wrapper
- `CacheService.get<T>()`: type-safe cache retrieval
- `ApiSuccessResponse<T>`: typed API envelope

### "How do you enforce strict typing in a legacy JS project?"

**See:** `tsconfig.json`

- `strict: true` enables all strict checks
- `noUncheckedIndexedAccess`: `arr[0]` is `T | undefined`
- `exactOptionalPropertyTypes`: `undefined ≠ missing`
- `noPropertyAccessFromIndexSignature`: forces bracket notation for dynamic keys
- `noImplicitReturns`: every code path must return

### "How do you model complex domain objects safely?"

**See:** `src/types/user.types.ts`

- Separate types per stage: DTO (input) → Entity (storage) → Public (output)
- `Omit<UserEntity, 'password'>` derives the public type from the entity
- TypeScript enforces that services return `User` (no password), not `UserEntity`

### "What are utility types?"

**See:** `src/types/common.types.ts`

- Built-in: `Omit`, `Pick`, `Partial`, `Required`, `Record`, `Readonly`
- Custom: `PartialBy<T, K>`, `RequiredBy<T, K>`, `DeepReadonly<T>`, `Dictionary<T>`
- Config uses `DeepReadonly` to prevent mutation
- `as const` + `typeof Roles[keyof typeof Roles]` for enum-like constants

### "How do you avoid `any` creeping into the codebase?"

**See:** `tsconfig.json`, entire codebase

- `strict: true` (includes `noImplicitAny`)
- Use `unknown` instead of `any` for truly unknown data, then narrow explicitly
- Zod schemas produce typed outputs (no casting needed)
- Error handler uses `instanceof` narrowing instead of `any` casting
- The only `as` assertions are branded type constructors (intentional)

### "How do you share types between frontend and backend?"

**See:** `src/types/index.ts`

- Barrel export: single import path for all shared types
- In a monorepo: extract `types/` to `packages/shared-types`
- Both FE and BE import `ApiSuccessResponse<T>`, `User`, `PaginationParams`, etc.
- TypeScript compiler catches contract violations at build time

---

## File-by-File Decision Map

| File | Demonstrates |
|------|-------------|
| `tsconfig.json` | Strict TS config, every flag intentional |
| `Dockerfile` | Multi-stage build, non-root user, layer caching |
| `docker-compose.yml` | Local dev stack, Redis integration |
| `.env.example` | Config documentation, secret management |
| `src/index.ts` | Graceful shutdown, unhandled error guards |
| `src/app.ts` | Middleware pipeline order, security layers |
| `src/container.ts` | Manual DI, composition root |
| `src/config/env.ts` | Zod config validation, fail-fast |
| `src/types/common.types.ts` | Branded types, utility types, generics |
| `src/types/user.types.ts` | Domain modeling, lifecycle types |
| `src/types/auth.types.ts` | Typed JWT payloads |
| `src/types/express.d.ts` | Declaration merging |
| `src/middleware/auth.middleware.ts` | JWT + RBAC |
| `src/middleware/correlation-id.middleware.ts` | Observability |
| `src/middleware/tenant.middleware.ts` | Multi-tenancy |
| `src/middleware/rate-limit.middleware.ts` | Rate limiting tiers |
| `src/middleware/validate.middleware.ts` | Boundary validation |
| `src/middleware/logger.middleware.ts` | Structured logging |
| `src/middleware/error-handler.middleware.ts` | Error hierarchy |
| `src/repositories/base.repository.ts` | Generic interface |
| `src/services/cache.service.ts` | Cache abstraction |
| `src/services/event-bus.service.ts` | Decoupled pub/sub |
| `src/services/worker.service.ts` | Worker thread pool |
| `src/jobs/queue.ts` | Background processing |
| `src/routes/v2/user.routes.ts` | API versioning |
| `src/routes/v1/events.routes.ts` | SSE real-time |
| `src/__tests__/*.test.ts` | Node.js test runner |
