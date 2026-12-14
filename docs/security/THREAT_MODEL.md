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

Reassess before exposing authentication and again before deployment. Open decisions include transcript retention, incident response ownership and abuse limits.
