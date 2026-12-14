# Development roadmap

Each phase owns its implementation and acceptance evidence. See [project status](PROJECT_STATUS.md) for the current state.

## Phase 00 — Project foundation

- **Objective.** Establish a reproducible design and repository baseline.
- **Prerequisites.** Workspace access and Git identity.
- **Deliverables.** Workspace manifests, engineering standards, ADRs and phase plan.
- **Acceptance criteria.** Required files and directory layout are present.
- **Tests.** Validate JSON, workspace discovery, relative links, ignore rules and staged content.
- **Dependencies.** Git, Node.js and npm. GitHub CLI for optional publication.
- **Completion conditions.** Verified initial commit and local tag exist. See the [checklist](phases/PHASE_00.md).

## Phase 01 — Native HTTP server

- **Objective.** Establish request handling and process lifecycle.
- **Prerequisites.** Phase 00 local baseline.
- **Deliverables.** Native server, config validation, routing, middleware, errors and health probes.
- **Acceptance criteria.** The server starts with valid config, routes requests, reports liveness and shuts down cleanly.
- **Tests.** Native runner checks routing, errors, limits and shutdown.
- **Dependencies.** Node.js LTS and TypeScript.
- **Completion conditions.** Server checks pass and status records the verified entry point.

Results are recorded in the [Phase 01 verification record](phases/PHASE_01.md).

## Phase 02 — PostgreSQL and migrations

- **Objective.** Establish durable storage and safe schema evolution.
- **Prerequisites.** Phase 01 and a working Docker engine.
- **Deliverables.** Compose database, pg pool, migration runner and initial storage decisions.
- **Acceptance criteria.** Bootstrap, upgrades and repeated migrations behave consistently. Readiness checks PostgreSQL.
- **Tests.** Integration checks for rollback, locking and startup from zero.
- **Dependencies.** PostgreSQL, pg and Docker Compose.
- **Completion conditions.** Migration workflow and database verification are documented and pass.

Results are recorded in the [Phase 02 verification record](phases/PHASE_02.md).

## Phase 03 — Authentication and authorization

- **Objective.** Establish verified identity and resource access.
- **Prerequisites.** Phase 02 and reviewed session model.
- **Deliverables.** Credential handling, session lifecycle, CSRF and authorization controls.
- **Acceptance criteria.** Cookie policy, expiry and privilege changes behave as specified.
- **Tests.** Auth integration and defensive isolation and CSRF checks.
- **Dependencies.** Trusted Argon2id library, node:crypto and PostgreSQL.
- **Completion conditions.** Threat model reviewed and authentication acceptance checks pass.

## Phase 04 — Conversation and message management

- **Objective.** Persist and retrieve user conversations.
- **Prerequisites.** Phase 03 ownership checks.
- **Deliverables.** Conversation and message endpoints, ordering and pagination.
- **Acceptance criteria.** Authors can access and manage their own history consistently.
- **Tests.** Integration checks for pagination, ownership and concurrent writes.
- **Dependencies.** Auth module, PostgreSQL and REST.
- **Completion conditions.** API contracts documented and persistence checks pass.

## Phase 05 — React chatbot interface

- **Objective.** Deliver a responsive bilingual chat shell.
- **Prerequisites.** Phase 04 API available.
- **Deliverables.** React views, native CSS, Fetch services, language switching and session flows.
- **Acceptance criteria.** Arabic RTL and English LTR flows work across supported viewports and via keyboard.
- **Tests.** Component tests and Playwright workflow checks.
- **Dependencies.** React, Vite, TypeScript and browser Fetch.
- **Completion conditions.** Bilingual accessibility and end-to-end checks pass.

## Phase 06 — Custom NLP chatbot engine

- **Objective.** Return grounded bilingual answers.
- **Prerequisites.** Phase 05 chat flow and curated corpus.
- **Deliverables.** Normalization, tokenization, intents, entities, TF-IDF ranking, fallback and feedback.
- **Acceptance criteria.** Labeled evaluation shows target relevance by language and reliable low-confidence fallback.
- **Tests.** Unit fixtures and held-out retrieval and feedback checks.
- **Dependencies.** Engine workspace, PostgreSQL FTS and reviewed corpus.
- **Completion conditions.** Evaluation thresholds agreed before testing, outcomes recorded and acceptance met.

## Phase 07 — Context and conversation memory

- **Objective.** Use authorized history to interpret later turns.
- **Prerequisites.** Phase 06 evaluated baseline.
- **Deliverables.** Context selection, bounded memory and retention policy.
- **Acceptance criteria.** Follow-ups resolve within a conversation and unrelated history stays inaccessible.
- **Tests.** Multi-turn, retention and context isolation tests.
- **Dependencies.** Conversation storage, engine and privacy requirements.
- **Completion conditions.** Quality and isolation checks pass and retention behavior is documented.

## Phase 08 — Streaming and real-time communication

- **Objective.** Deliver incremental results over SSE.
- **Prerequisites.** Phase 07 and defined response lifecycle.
- **Deliverables.** SSE framing, cancellation, retry policy and proxy configuration.
- **Acceptance criteria.** Clients receive ordered events and recover final responses after interruption.
- **Tests.** Stream lifecycle, reconnect and concurrency checks.
- **Dependencies.** Native HTTP, Fetch, Nginx and SSE.
- **Completion conditions.** Stream and proxy acceptance checks pass under agreed load.

## Phase 09 — Security, testing, and optimization

- **Objective.** Harden and benchmark the integrated system.
- **Prerequisites.** Phases 01–08 and agreed performance budgets.
- **Deliverables.** Threat review, CI gates, observability and targeted optimizations.
- **Acceptance criteria.** Security controls and latency, throughput and error budgets are met.
- **Tests.** Full test suite, defensive security checks and k6 runs.
- **Dependencies.** GitHub Actions, Playwright, k6 and telemetry.
- **Completion conditions.** Release risks resolved or documented and test evidence reviewed.

## Phase 10 — Deployment and v1.0.0 release

- **Objective.** Ship the reviewed production build.
- **Prerequisites.** Phase 09 sign-off and approved deployment target.
- **Deliverables.** Container delivery, secret provisioning, backups, runbooks and release notes.
- **Acceptance criteria.** HTTPS, readiness, rollback and restore are verified in the target environment.
- **Tests.** Deployment smoke, backup restore and rollback exercises.
- **Dependencies.** Docker, Compose, Nginx, PostgreSQL and GitHub Actions.
- **Completion conditions.** Verified release published with v1.0.0 and support ownership recorded.
