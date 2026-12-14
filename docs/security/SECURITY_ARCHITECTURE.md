# Security architecture

- Use opaque, cryptographically random server-side sessions. Rotate on authentication and privilege change, enforce expiry and revocation, and use HttpOnly, Secure and SameSite cookies over HTTPS.
- Use a trusted Argon2id implementation and benchmark parameters against current guidance. Use Node.js cryptographic APIs for random tokens and standard primitives. Custom cryptographic primitives are prohibited. [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- Protect unsafe requests with CSRF tokens and origin validation, including the login boundary. Check authorization and resource ownership server-side on every request.
- Validate and bound input, bind SQL parameters, render untrusted content as escaped text, and configure CSP, HSTS on HTTPS, and other security headers.
- Limit sign-in attempts, request rates and active streams. Trust forwarded identity headers only from the configured proxy.
- Inject secrets through the deployment environment or secret store. Use least-privilege roles. Audit security events with access controls and retention. Exclude credentials, raw session tokens and message content from logs.

Review the [threat model](THREAT_MODEL.md) as trust boundaries change.
