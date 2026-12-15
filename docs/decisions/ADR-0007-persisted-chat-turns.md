# ADR 0007 · Durable sessions and chat turns

Status. Accepted for the local implementation.

The browser uses same-origin REST. PostgreSQL stores SHA-256 digests of opaque session IDs and associates each session with a single account. HTTPS uses host-prefixed cookies. A login challenge protects the sign-in boundary, and later writes require the session CSRF token and configured Origin. Account provisioning and privilege changes use the local management command. A privilege change revokes that account's sessions in the same transaction.

The server allocates two positions per new turn while locking the owner-scoped conversation row. It inserts the user message and assistant reply together. Only explicit follow-ups reuse the most recent assistant's knowledge reference from the last eight messages in the same conversation. The starter corpus is small and versioned with the engine. Its in-memory TF-IDF index uses the same text normalization for indexing and querying. Evaluate PostgreSQL FTS if the corpus grows past this approach's operational needs.

SSE delivers a persisted response in ordered chunks. REST provides the canonical reply and remains available after a disconnect. This keeps retries and delivery independent of generating or storing a second answer. Source entries cite repository documentation in the corpus.

See the [API contract](../api/API_DESIGN.md) and [threat model](../security/THREAT_MODEL.md).
