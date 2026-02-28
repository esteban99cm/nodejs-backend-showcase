# Node.js Backend Showcase

[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](http://makeapullrequest.com)

> A production-ready Node.js + TypeScript backend showcasing scalable architecture patterns, clean code practices, and modern development workflows.

This project demonstrates real-world architecture decisions you'd expect from senior/lead engineers: layered architecture, dependency injection, comprehensive error handling, JWT authentication with RBAC, API versioning, and more. Every file is intentional — see [ARCHITECTURE.md](ARCHITECTURE.md) for the full decision map.

## Quick Start

```bash
# Install
npm install

# Run (development with hot-reload)
npm run dev

# Build
npm run build

# Run (production)
npm start

# Test
npm test

# Type check
npm run lint
```

## What This Demonstrates

| Topic | Where to Look |
|-------|--------------|
| Scalable architecture | `src/app.ts`, `src/container.ts`, layered structure |
| TypeScript strict mode | `tsconfig.json`, `src/types/` |
| Branded types | `src/types/common.types.ts` |
| Generic repository | `src/repositories/base.repository.ts` |
| DI container | `src/container.ts` |
| Config validation | `src/config/env.ts` |
| JWT auth + RBAC | `src/middleware/auth.middleware.ts` |
| API versioning | `src/routes/v1/` vs `src/routes/v2/` |
| Rate limiting | `src/middleware/rate-limit.middleware.ts` |
| SSE real-time | `src/routes/v1/events.routes.ts` |
| Distributed caching | `src/services/cache.service.ts` |
| Background jobs | `src/jobs/queue.ts` |
| Worker threads | `src/services/worker.service.ts` |
| Multi-tenancy | `src/middleware/tenant.middleware.ts` |
| Observability | `src/middleware/correlation-id.middleware.ts` |
| Error handling | `src/utils/errors.ts` |
| Testing | `src/__tests__/` |
| Docker | `Dockerfile`, `docker-compose.yml` |

## API Endpoints

```
GET    /health                    Health check
POST   /api/v1/auth/login         Login (returns JWT)
POST   /api/v1/auth/refresh       Refresh access token
GET    /api/v1/auth/me            Current user info

POST   /api/v1/users              Register user
GET    /api/v1/users              List users (admin)
GET    /api/v1/users/:id          Get user
PATCH  /api/v1/users/:id          Update user
DELETE /api/v1/users/:id          Delete user (admin)

GET    /api/v1/events/stream      SSE event stream

GET    /api/v2/users              List users (enriched, admin)
GET    /api/v2/users/:id          Get user (enriched)
```

## Architecture

See **[ARCHITECTURE.md](ARCHITECTURE.md)** for the complete decision map linking every file to the interview question it answers.

## Docker

```bash
# Local development with Redis
docker compose up -d

# Production build only
docker build -t nodejs-backend-showcase .
```

## License

MIT © 2026
