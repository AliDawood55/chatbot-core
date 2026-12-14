# Components

| Component | Boundary |
| --- | --- |
| Frontend | Pages, reusable components, layouts, locale and session context, native Fetch services |
| HTTP core | Native server lifecycle, request limits, router, middleware and error mapping |
| Auth and users | Credentials, sessions and identity |
| Conversations and messages | Ownership, lifecycle, ordered messages and response orchestration |
| Feedback | Associates an authenticated user's evaluation with an accessible response |
| Realtime | Stream framing, cancellation and resource limits |
| Database | Connection pool, query adapters and transaction boundaries |
| Chatbot engine | Language processing, retrieval, context and response composition through explicit inputs |
| Shared | Contracts and primitives usable by browser and server without platform dependencies |

The engine receives corpus candidates and contextual data through its caller. Backend adapters own I/O. Browser code imports shared contracts only.
