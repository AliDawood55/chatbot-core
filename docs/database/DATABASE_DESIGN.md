# Database design

## PostgreSQL foundation

Docker Compose runs PostgreSQL 18.7 with a named volume mounted at `/var/lib/postgresql`, a loopback-only host port, and a `pg_isready` health check. The initialization script creates separate login roles on the first start of an empty volume. Consult the [PostgreSQL version policy](https://www.postgresql.org/support/versioning/) when updating the pinned image.

| Role | Access |
| --- | --- |
| `postgres` | Container bootstrap and administration |
| `chatbot_migrator` | Owns the `chatbot` application schema and the private `chatbot_migrations` schema. Can create temporary objects for the runner. |
| `chatbot_runtime` | Can connect, use the application schema, and read or write migrator-created tables and use their sequences. Has no schema creation privileges or migration history access. |

The backend creates one bounded `pg` pool per process. Call the database's `query(sql, values)` with trusted SQL text and positional parameters for values. For multiple statements, use `transaction(async tx => …)` and perform all queries through the provided executor. A failed operation rolls back, clients are released in a finalizer, and unusable connections are discarded. The backend drains HTTP before closing the pool. SQL text, parameters, credentials, and driver exception details stay out of application logs.

## Proposed application entities

| Proposed entity | Relationship or invariant |
| --- | --- |
| User | Owns sessions and conversations. Login identifier is unique under the chosen normalization policy. |
| Session | References one user, expires, and can be revoked. |
| Conversation | Belongs to one user and contains ordered messages. |
| Message | Belongs to one conversation and records role and order. |
| Knowledge entry | Stores curated language-specific content and provenance. |
| Feedback | Associates a user with an accessible response and an evaluation. |
| Audit event | Records security-relevant actions with minimal actor and request metadata. |

Use pooled `pg` connections and parameterized queries. Run multi-statement invariants on one checked-out client inside a transaction and release it in all cases. Plan primary and foreign keys, uniqueness and validity constraints, indexes for ownership and ordering, and GIN indexes for selected FTS vectors. Confirm deletion, retention and index choices against real queries in Phase 02 and later feature phases.
