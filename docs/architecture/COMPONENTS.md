# Components

| Component | Boundary |
| --- | --- |
| Frontend | Pages, reusable components, layouts, locale and session context, native Fetch services |
| HTTP core | Native server lifecycle, request limits, router, middleware and error mapping |
| Auth and users | Credentials, sessions and identity |
| Conversations and messages | Ownership, lifecycle, ordered messages and response orchestration |
| Feedback | Associates an authenticated user's evaluation with an accessible response |
| Realtime | Stream framing, cancellation and resource limits |
| Database | The backend's `database/` directory owns PostgreSQL configuration, its connection pool, parameterized queries, transactions, and migration runner. See [database design](../database/DATABASE_DESIGN.md). |
| Chatbot engine | Language processing, retrieval, context and response composition through explicit inputs |
| Shared | Contracts and primitives usable by browser and server without platform dependencies |

The engine receives corpus candidates and contextual data through its caller. Backend adapters own I/O. Browser code imports shared contracts only.

## Phase 01 HTTP backend

`apps/backend/src/index.ts` validates startup through `config/`, constructs the server through `http/`, and starts it through `core/`. It registers shutdown on SIGINT and SIGTERM. The lifecycle closes listeners, drains active requests, and closes remaining HTTP connections when the shutdown deadline expires.

For each application request, the server creates a context with a fresh ID, applies headers from `security/`, and calls the asynchronous middleware stack. Middleware awaits `next()` to wrap downstream work and may short-circuit by sending a response. The router matches exact paths and decoded `:parameter` segments, prefers literal segments, and exposes repeated query values through `URLSearchParams`. Handlers opt into bounded JSON parsing via `readJson`, validate the resulting unknown value, and return responses with `sendJson`. The server centrally maps errors from `errors/` and records structured completion metadata through `core/`. See the [API conventions](../api/API_CONVENTIONS.md).
