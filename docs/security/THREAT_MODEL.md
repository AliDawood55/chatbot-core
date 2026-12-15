# Threat model

Assets include credentials, sessions, private transcripts, knowledge integrity, secrets and service availability. Trust boundaries include browser to Nginx, proxy to API, API to PostgreSQL, maintainers to knowledge inputs, and CI to deployment.

| Threat | Planned control | Acceptance evidence |
| --- | --- | --- |
| Session theft and fixation | Secure cookie flags, rotation and revocation | Expiry and privilege transition tests |
| Cross-user disclosure | Server-side ownership checks | Two-account isolation checks |
| Forged state changes | Token and origin checks | Rejection of missing or invalid CSRF proof |
| Injection and unsafe rendering | Bound SQL values, validation and text rendering | Defensive integration and UI checks |
| Stream exhaustion and credential abuse | Rate limits, concurrency caps and cancellation | Bounded load and cleanup checks |
| Corpus tampering and credential leaks | Restricted updates, audit events and scoped secrets | Permissions and redaction review |

The local integration suite exercises ownership, correct and invalid CSRF proof, expiry, session revocation, and per-account rate limits. The browser tests cover session cookies, logout and escaped text rendering through React. Reassess before public deployment and agree on backup retention, incident ownership, edge abuse limits, and acceptable load. See [verification](../phases/PHASE_03_08.md).
