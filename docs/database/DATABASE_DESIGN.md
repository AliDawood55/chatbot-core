# Database design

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
