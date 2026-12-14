# Development guide

Use PowerShell from the repository root. The foundation was prepared with Git 2.54.0.windows.1, Node.js 24.17.0, npm 11.13.0, Docker CLI 29.9.2 and Compose v5.6.1. VS Code was present. See [stack policy](../TECHNOLOGY_STACK.md) for version decisions.

```powershell
node --version
npm.cmd --version
npm.cmd pkg get name --workspaces
git status --short --branch
git diff --check
```

## Backend

Run from the repository root using Node.js 24 and npm 11. The start script reads an optional root `.env`. Existing process environment values take precedence. Copy `.env.example` to an ignored `.env` only when changing defaults. Keep production secrets outside Git.

```powershell
npm.cmd ci
npm.cmd run build --workspace @chatbot-core/backend
npm.cmd run start --workspace @chatbot-core/backend
```

From another terminal, run `Invoke-RestMethod http://127.0.0.1:3000/health`. Stop the server with Ctrl+C. Run `npm.cmd test --workspace @chatbot-core/backend` to compile and run the native Node.js test suite on ephemeral ports.

| Variable | Default | Valid values |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, `production` |
| `HOST` | `127.0.0.1` | IP address or `localhost` |
| `PORT` | `3000` | 1–65535, or 0 for ephemeral ports in test mode |
| `HTTP_BODY_LIMIT_BYTES` | 65536 | 1–10485760 bytes |
| `HTTP_HEADERS_TIMEOUT_MS` | min(10000, request timeout) | 1 ms through the request timeout |
| `HTTP_REQUEST_TIMEOUT_MS` | 30000 | 1–300000 ms |
| `HTTP_KEEP_ALIVE_TIMEOUT_MS` | 5000 | 1–120000 ms before Node's internal timeout buffer |
| `HTTP_SHUTDOWN_TIMEOUT_MS` | 10000 | 1–120000 ms |

Invalid values fail startup. The native header and request timeouts govern receipt of client data and are checked periodically. Handler execution has no separate deadline in Phase 01. See the [Node.js HTTP reference](https://nodejs.org/docs/latest-v24.x/api/http.html).
