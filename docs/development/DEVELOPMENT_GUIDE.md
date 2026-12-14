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

## PostgreSQL development

Copy `.env.example` to `.env` if you have not created it yet. Set distinct values for `DB_ADMIN_PASSWORD`, `DB_MIGRATION_PASSWORD` and `DB_RUNTIME_PASSWORD`. Start the development database from the repository root.

```powershell
docker compose up -d --wait postgres
npm.cmd ci
npm.cmd run build --workspace @chatbot-core/backend
npm.cmd run db:migrate --workspace @chatbot-core/backend -- apply
npm.cmd run start --workspace @chatbot-core/backend
```

The backend starts without database configuration when `DB_RUNTIME_PASSWORD` is empty, and readiness returns 503 until the backend starts with credentials and can query PostgreSQL. Run `Invoke-RestMethod http://127.0.0.1:3000/health/ready` from another shell. Use `docker compose stop postgres` to stop the database while keeping its volume. See the [migration commands](../database/MIGRATION_STRATEGY.md) and [role strategy](../database/DATABASE_DESIGN.md).

| Variable | Default and behavior |
| --- | --- |
| `DB_HOST` | `127.0.0.1` for the backend and CLI |
| `DB_PORT` | `5432` for the loopback port and client connections |
| `DB_NAME` | `chatbot_core`, lowercase PostgreSQL identifier |
| `DB_ADMIN_PASSWORD` | Required for development bootstrap |
| `DB_MIGRATION_PASSWORD` | Required for development bootstrap and migration CLI |
| `DB_RUNTIME_PASSWORD` | Required for development bootstrap and database-backed readiness |
| `DB_TLS` | `false` locally, or `true` for certificate verification |
| `DB_POOL_SIZE` | 5 runtime clients. Accepted range 1–50. The migration pool uses one client. |
| `DB_CONNECT_TIMEOUT_MS` | 1000 ms. Accepted range 1–30000 ms. |
| `DB_STATEMENT_TIMEOUT_MS` | 1000 ms at PostgreSQL for runtime statements. Accepted range 1–60000 ms. |
| `DB_MIGRATION_TIMEOUT_MS` | 30000 ms for migration statements, including advisory-lock acquisition. Accepted range 1–600000 ms. |

The client-side query watchdog is 500 ms longer than its PostgreSQL statement timeout. Readiness uses the runtime pool acquisition and statement deadlines.

### Isolated integration suite

Run this in a fresh PowerShell session after compiling the backend. It uses a unique Compose project, a new database and a Docker-assigned loopback port. Its named volume is retained.

```powershell
$id = [guid]::NewGuid().ToString('N').Substring(0, 10)
$project = "chatbot-core-pgtest-$id"
$env:DB_NAME = "chatbot_core_test_$id"
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = '0'
$env:DB_TLS = 'false'
$env:DB_ADMIN_PASSWORD = [guid]::NewGuid().ToString('N')
$env:DB_MIGRATION_PASSWORD = [guid]::NewGuid().ToString('N')
$env:DB_RUNTIME_PASSWORD = [guid]::NewGuid().ToString('N')
try {
  docker compose -p $project up -d --wait postgres
  if ($LASTEXITCODE) { throw 'Isolated database did not start' }
  $binding = docker compose -p $project port postgres 5432
  if ($LASTEXITCODE -or $binding -notmatch '^127\.0\.0\.1:(\d+)$') { throw 'Missing loopback port' }
  $env:DB_PORT = $Matches[1]
  npm.cmd run test:integration --workspace @chatbot-core/backend
  if ($LASTEXITCODE) { throw 'Database integration suite failed' }
} finally {
  docker compose -p $project down
}
```
