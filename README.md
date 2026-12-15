# Stalk Talk

A real-time chat application with OAuth login, persistent rooms and messages, and horizontal scaling via Redis pub/sub.

[![CI](https://github.com/Ashish-CodeJourney/Stalk-Talk/actions/workflows/ci.yml/badge.svg)](https://github.com/Ashish-CodeJourney/Stalk-Talk/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## Features

- **OAuth login** — GitHub and Google with CSRF `state`; JWT access tokens (15 min) refreshed silently before expiry, rotating httpOnly refresh cookies (7 days) revoked on logout
- **Persistent rooms and messages** — PostgreSQL via Prisma ORM
- **Real-time messaging** — Socket.IO with Redis adapter for horizontal scaling
- **Typing indicators** — debounced, per-room
- **Presence** — per-connection heartbeats in a Redis sorted set per room (multi-tab aware, stale after 45s)
- **Optimistic sends** — messages appear instantly, deduplicated on server echo
- **Message history** — cursor-based pagination with "Load older messages"; list follows new messages unless you have scrolled up
- **Edits, deletes and reactions** — authors edit or soft-delete their own messages; emoji reactions per message
- **Validated socket events** — every payload is checked against the shared Zod schemas, and room events require joining the room first
- **Rate limiting** — per-IP via `@fastify/rate-limit`

---

## Architecture

```
stalk-talk/
├── apps/
│   ├── api/          Fastify v5 · Prisma · Socket.IO · JWT
│   └── web/          React 18 · Tanstack Query v5 · socket.io-client
├── packages/
│   ├── types/        Shared Zod schemas (User, Room, Message, socket events)
│   └── config/       Shared tsconfig base
├── docker-compose.yml  Postgres 16 + Redis 7 for local dev
└── Makefile
```

**Stack:**

| Layer | Technology |
|---|---|
| API framework | Fastify v5 (TypeScript, ESM) |
| Database | PostgreSQL 16 + Prisma ORM |
| Real-time | Socket.IO 4 + `@socket.io/redis-adapter` |
| Cache / pub-sub | Redis 7 + ioredis |
| Auth | OAuth2 (GitHub + Google) + jsonwebtoken + bcryptjs |
| Frontend | React 18 + Vite + Tanstack Query v5 |
| Types | Zod schemas shared across API and web |
| Testing | Vitest + Testing Library (315 tests) |

---

## Quick Start

### Prerequisites

- Node.js 22+, pnpm 10+, Docker

### Run locally

```bash
make install       # install all dependencies
make db-up         # start Postgres + Redis via Docker
make db-migrate    # create database tables (first time)
make dev-api       # API on http://localhost:5000
make dev-web       # web on http://localhost:5173
```

Copy `apps/api/.env.example` to `apps/api/.env` and fill in your OAuth credentials before starting the API.

---

## Environment Variables

**`apps/api/.env`**

```env
DATABASE_URL=postgresql://stalktalk:stalktalk@localhost:5432/stalktalk
REDIS_URL=redis://localhost:6379
JWT_SECRET=<random 32+ char string>      # required; the API refuses to start without it
REFRESH_SECRET=<different 32+ char string>  # required; must differ from JWT_SECRET
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
FRONTEND_URL=http://localhost:5173       # the only origin allowed by CORS
API_URL=http://localhost:5000
PORT=5000                                # optional
```

**`apps/web/.env`**

```env
VITE_API_URL=http://localhost:5000
```

---

## Makefile Reference

```bash
make dev           # start Postgres + Redis + API + web together
make stop          # kill whatever's on :5000/:5173
make test          # run all tests
make typecheck     # TypeScript check across all packages
make lint          # ESLint across all packages
make format        # Prettier write across the repo
make build         # compile all packages
make db-studio     # open Prisma Studio in browser
make db-reset      # wipe and re-migrate (dev only)
make deploy-web    # build + vercel --prod
make deploy-api    # trigger a Render deploy via its Deploy Hook
make clean         # stop dev servers and remove dist/ directories
```

See all targets in [`Makefile`](Makefile).

---

## API Reference

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/health` | — | Health check |
| GET | `/auth/github` | — | GitHub OAuth redirect |
| GET | `/auth/github/callback` | — | GitHub OAuth callback |
| GET | `/auth/google` | — | Google OAuth redirect |
| GET | `/auth/google/callback` | — | Google OAuth callback |
| POST | `/auth/refresh` | cookie | Issue new access token |
| DELETE | `/auth/logout` | cookie | Revoke refresh token and clear cookie |
| GET | `/users/me` | JWT | Current user profile |
| GET | `/rooms` | JWT | List all rooms |
| POST | `/rooms` | JWT | Create a room |
| GET | `/rooms/:id/messages` | JWT | Message history (cursor pagination) |
| POST | `/rooms/:id/join` | JWT | Join a room |
| DELETE | `/rooms/:id/leave` | JWT | Leave a room |
| POST | `/rooms/:id/read` | JWT | Mark room as read |
| GET | `/rooms/:id/members` | JWT | Room members |

**Socket.IO events** (handshake: `auth: { token }`; room events require `room:join` first):

| Direction | Event | Payload |
|---|---|---|
| client → server | `room:join` | `{ roomId }` |
| client → server | `room:leave` | `{ roomId }` |
| client → server | `message:send` | `{ roomId, text }` (1–2000 chars, trimmed) |
| client → server | `message:edit` | `{ messageId, text }` |
| client → server | `message:delete` | `{ messageId }` |
| client → server | `reaction:toggle` | `{ messageId, emoji }` |
| client → server | `typing:start` / `typing:stop` | `{ roomId }` |
| server → client | `message:new` / `message:edited` | `Message` |
| server → client | `message:deleted` | `{ messageId, roomId }` |
| server → client | `reaction:updated` | `{ messageId, roomId, reactions }` |
| server → client | `room:users` | `{ roomId, users }` |
| server → client | `typing:update` | `{ roomId, userId, isTyping }` |
| server → client | `error` | `{ code, message }` (`INVALID_PAYLOAD`, `INVALID_MESSAGE`, `NOT_IN_ROOM`, ...) |

---|---|---|
| client → server | `room:join` | `{ roomId }` |
| client → server | `room:leave` | `{ roomId }` |
| client → server | `message:send` | `{ roomId, text }` |
| client → server | `typing:start` | `{ roomId }` |
| client → server | `typing:stop` | `{ roomId }` |
| server → client | `message:new` | `Message` |
| server → client | `presence:update` | `{ roomId, userIds }` |
| server → client | `typing:update` | `{ roomId, userIds }` |

---

## Deployment

See [`DEPLOYMENT.md`](DEPLOYMENT.md) for a step-by-step guide using free-tier services (Render + Supabase + Upstash + Vercel).

---

## License

[MIT](LICENSE) © 2026 Ashish Vaghela
