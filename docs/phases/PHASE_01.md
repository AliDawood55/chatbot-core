# Phase 01 — Native HTTP server

The backend starts from `apps/backend/src/index.ts`. See the [component boundaries](../architecture/COMPONENTS.md), [endpoint contract](../api/API_DESIGN.md), and [development commands](../development/DEVELOPMENT_GUIDE.md).

| Acceptance criterion | Observed evidence |
| --- | --- |
| Install and compile on the supported runtime | `npm.cmd ci` and backend TypeScript build passed on Node.js 24.17.0 and npm 11.13.0. |
| Start with validated configuration, serve health and route requests | Native test runner passed configuration, startup, liveness, static and parameterized routing, request ID, 404 and 405 checks. |
| Bound request processing and handle failures safely | Tests passed for content type, malformed UTF-8 and JSON, declared and streamed body sizes, error envelopes, log redaction, headers, and native 408 for incomplete headers and bodies. |
| Shut down within a configured drain period | Tests verified normal completion of an in-flight request, rejection of new connections, repeated shutdown calls, and forced closure after the deadline. |
| Verify using a running backend process | HTTP smoke checks returned 200 for all three endpoints, 404 for an unknown route, and 405 for an unsupported method. Successful responses carried request IDs and security headers. |

The native runner reported 13 passing tests. The registry audit reported zero known vulnerabilities at verification time. The smoke process exercised the application entry point, and shutdown behavior was exercised through integration tests. See [security limitations](../security/SECURITY_ARCHITECTURE.md).
