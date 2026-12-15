# Local verification for phases 03–08

| Phase | Implemented behavior and observed evidence |
| --- | --- |
| 03 · Authentication | Native Argon2id with individual salts, bounded login verification, session expiry and revocation, role-change rotation, CSRF and Origin checks. Application integration exercised a real PostgreSQL 18.4 instance and two accounts. |
| 04 · Storage | Owner-scoped conversation and message endpoints, cursors and concurrent sequential creation. PostgreSQL integration confirmed isolation, ordered message pairs and cascading deletion. |
| 05 · Interface | Chromium covered Arabic RTL and English LTR, form and keyboard submission, session persistence, feedback persistence, mobile menu, deletion and logout. Vite and TypeScript builds passed. |
| 06 · Engine | The local corpus covers eight project topics. Labeled queries matched 8/8 English and 8/8 Arabic. Four unrelated queries produced fallback. The fixtures are small and cover project support questions. |
| 07 · Context | The database integration verified an explicit follow-up in the original conversation and fallback for the same prompt in another conversation. Context is bounded to the last eight messages and the first preceding assistant reply in that window. |
| 08 · Streaming | Application integration verified event order, replay after an event ID, cancellation and ownership. Chromium received and displayed SSE. Compose configuration parsed successfully. The Nginx container path awaits a permitted Docker engine. |

The 16 existing backend checks, the three engine checks, the PostgreSQL migration suite, the application integration suite and the Chromium workflow passed. Compose configuration validation passed. The Docker Engine pipe rejected access and the npm audit endpoint was unavailable in this environment. See the [architecture record](../decisions/ADR-0007-persisted-chat-turns.md) and [API documentation](../api/API_DESIGN.md).
