# Changelog

## Unreleased

- Added loopback PostgreSQL development infrastructure, separate runtime and migration roles, and a bounded database pool with parameterized queries and transactions.
- Added the locked SQL migration runner and database-backed readiness while keeping liveness independent. See the [Phase 02 verification record](docs/phases/PHASE_02.md).

- Added the native HTTP backend with health probes, validated environment configuration, request routing, async middleware, bounded JSON parsing, structured logging, and graceful shutdown.
- Added a reproducible TypeScript build and native HTTP integration tests. See the [Phase 01 verification record](docs/phases/PHASE_01.md).

## 0.0.1 (2026-12-15)

- Established the npm workspace layout and foundational configuration.
- Recorded system, API, database, security, and chatbot architecture decisions.
- Added contributor and agent instructions, a Phase 00 checklist, and a development roadmap.
- Recorded verification in [project status](docs/PROJECT_STATUS.md).
