# ADR 0008 — Guest access and password recovery

The homepage supports an optional sign-in invitation. Guests use the existing bilingual chatbot engine through a stateless endpoint. Guest messages remain in the page's memory. Signed-in users continue to use their private PostgreSQL conversation history.

Public registration creates a standard user with a unique username and recovery email. Accounts provisioned before this feature can continue to sign in. Email is nullable for operator-provisioned accounts.

Password recovery mails a cryptographically random, eight-digit code to the email on record. PostgreSQL stores an HMAC digest, an expiration and the attempt count. Codes expire after 60 seconds, allow at most five failed submissions and are consumed in the password update transaction. The transaction also revokes all existing sessions for the account. The user signs in again with the new password.

Recovery requests return the same accepted response and TTL before the email lookup or SMTP send. Per-address, per-email and concurrency limits apply. The current code remains valid while a resend request is inside its 60-second window. SMTP delivery failures are logged by request ID. Passwords, codes, raw URLs and recipient addresses are excluded from application logs.

The local Compose topology sends mail to Mailpit on the private network and publishes its inbox on loopback. External deployment uses a configured TLS-protected SMTP transport and an independent recovery secret. See the [local guide](../deployment/LOCAL_DEPLOYMENT.md) and [OWASP recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).
