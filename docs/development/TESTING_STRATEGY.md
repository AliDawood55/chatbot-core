# Testing strategy

| Layer | Approach |
| --- | --- |
| Unit and HTTP | Node.js native test runner, pure functions and real ephemeral HTTP ports |
| Components | React component tests for user-visible behavior, focus and direction |
| Integration | Disposable PostgreSQL with actual migrations and transactional invariants |
| End to end | Playwright for sign-in, chat, locale switching, streaming and cancellation |
| Performance | k6 for request latency, error budgets and concurrent streaming |
| Security | Authorization isolation, cookie and CSRF checks, redaction and input limits |
| Retrieval | Labeled Arabic and English fixtures and a held-out quality suite |

Introduce GitHub Actions checks as runnable suites become available. Build once and promote the verified artifact in release workflows. Capture commands, results and skipped checks in each PR.
