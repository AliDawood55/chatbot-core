# Security architecture

- Use opaque, cryptographically random server-side sessions. Rotate on authentication and privilege change, enforce expiry and revocation, and use HttpOnly, Secure and SameSite cookies over HTTPS.
- Use a trusted Argon2id implementation and benchmark parameters against current guidance. Use Node.js cryptographic APIs for random tokens and standard primitives. Custom cryptographic primitives are prohibited. [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- Protect unsafe requests with CSRF tokens and origin validation, including the login boundary. Check authorization and resource ownership server-side on every request.
- Validate and bound input, bind SQL parameters, render untrusted content as escaped text, and configure CSP, HSTS on HTTPS, and other security headers.
- Limit sign-in attempts, request rates and active streams. Trust forwarded identity headers only from the configured proxy.
- Inject secrets through the deployment environment or secret store. Use least-privilege roles. Audit security events with access controls and retention. Exclude credentials, raw session tokens and message content from logs.

Review the [threat model](THREAT_MODEL.md) as trust boundaries change.

## Phase 01 controls and limits

The backend binds to loopback by default and serves plain HTTP locally. Application responses use CSP, frame denial, MIME sniff prevention, no-referrer, and no-store headers. JSON readers enforce a UTF-8 media type and byte limits. Native header and request timeouts bound incomplete requests. Request logs include the request ID, method, registered route template, status, outcome and elapsed time. URLs, query data, authorization, cookies, payloads, and exception details are excluded.

Phase 01 originally exposed a loopback development service. See the session and release sections for subsequent controls.

## Phase 02 database controls and limits

The loopback-only Compose database uses separate runtime and migration credentials. The bootstrap administrator has elevated privileges and belongs to Compose initialization and local administration. The development container receives its bootstrap credentials through environment variables, which are visible to Docker operators. Use distinct local secrets, keep `.env` out of Git, and supply deployment roles their own credentials through secret management. The dev container uses plain PostgreSQL transport on loopback. For a provisioned TLS server, `DB_TLS=true` enables certificate verification using the Node.js trust store. Initialization runs once on an empty volume. Rotate credentials on an existing instance with an authorized PostgreSQL administration procedure and update the corresponding secret.

## Sessions, ownership and data retention

Accounts are provisioned through the management command. Passwords use 19 MiB Argon2id, two passes, one lane, and an individual 16-byte salt. A session lasts up to 12 hours. Sign-in rotates the presented session and uses a 10-minute login challenge cookie. HTTPS cookies use the `__Host-` prefix and the Secure flag. Session and challenge cookies are HttpOnly and SameSite Strict. Writes require the configured Origin and a matching CSRF token. The login limiter bounds work per account, direct peer, and process, with four outstanding password verifications.

Authentication controls use the socket peer address. A reverse proxy groups sign-ins under its address in this initial deployment. A public deployment must define trusted-proxy rate policy at its edge. Logs identify request IDs and events without including credentials, request bodies, or transcripts. Local history persists until the account owner deletes a conversation or an authorized operator removes the account. Messages, reply context, and feedback follow the conversation lifecycle. Release retention and backup rules require deployment review.

See the [session and chat-turn decision](../decisions/ADR-0007-persisted-chat-turns.md) and [release status](../PROJECT_STATUS.md).
