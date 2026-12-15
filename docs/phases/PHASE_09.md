# Phase 09 local verification

The Windows development machine ran the checks below on 2026-12-15 using Node 24.17.0, Docker Engine 29.9.2, Compose 5.6.1 and PostgreSQL 18.7. The Compose checks used disposable project volumes and loopback host ports.

| Check | Observed result |
| --- | --- |
| Build and native tests | TypeScript and Vite built successfully. All 16 backend and 3 engine tests passed. |
| Dependency advisories | `npm audit --audit-level=high` reported zero vulnerabilities. |
| Database integration | A disposable database passed bootstrap, migration locking and idempotence, rollback, role permissions and readiness checks. |
| Application integration | Passed sign-in, CSRF and ownership checks, private conversation persistence and SSE lifecycle. |
| Browser | Chromium passed the bilingual chat workflow both through Vite and through the built Nginx container. The Compose run checked readiness and the static page's CSP, then exercised login, SSE, feedback, deletion and logout. |
| Restore rehearsal | `pg_dump -Fc` and `pg_restore --single-transaction --exit-on-error` restored a fixture to a distinct, freshly initialized PostgreSQL volume. The migration runner reported all three migrations applied, and the runtime role read the ordered transcript and its rating. |
| Image rollback rehearsal | The isolated stack switched the backend to the previous image, then back to the candidate. Both image IDs and readiness through Nginx were verified. The PostgreSQL container and fixture account survived both transitions. |

The [Verify workflow](../../.github/workflows/verify.yml) provisions separate databases for migration and application checks on GitHub Actions. Its browser test uses the full Compose application.

## Backend observability

The backend writes structured JSON to standard output. Use `docker compose --profile app logs --no-log-prefix backend` to inspect the local stream.

| Events | Measurements |
| --- | --- |
| `http.request` and `http.error` | Request correlation, status, outcome and elapsed time. Aggregate request durations and failure rates by method and route template. |
| `database.pool` | Open connections, idle connections, waiting operations and configured capacity. The running backend samples the pool once a minute. |
| `sse.opened`, `sse.closed` and `sse.rejected` | Active streams per backend process, completion and interruption outcomes, and requests rejected by the stream limits. The request ID connects each stream to its HTTP entry. |

PostgreSQL integration checked the queue and idle counts using a one-connection pool. Application integration verified SSE opening, completion and disconnect cleanup. The same test checked that HTTP logs contain route templates in place of conversation and reply IDs.

After adding telemetry, the isolated Docker run repeated the 30-second k6 baseline. It completed 192 iterations and 771 HTTP requests with zero request failures. The p95 was 9.77 ms for sending a turn and 49.27 ms for completing an SSE response. Logs recorded 192 stream openings and 192 completions. The active stream count returned to zero, and the sampled database pool had one connection with no operations waiting.

## Local performance baseline

k6 used two virtual users and one dedicated test account for 30 seconds. Each iteration created a conversation, posted an English prompt, verified the completed SSE response against the stored reply and deleted the conversation. Local smoke thresholds were set before the run.

| Metric | Smoke threshold | Observed |
| --- | --- | --- |
| Completed iterations | At least 50 | 192 (6.36/s) |
| Failed HTTP requests | Zero | 0 of 771 |
| Successful checks | 100% | 1,153 of 1,153 |
| Send-turn request p95 | Under 500 ms | 9.19 ms |
| Complete SSE request p95 | Under 1,000 ms | 49.4 ms |

Create a dedicated account using the [local setup guide](../deployment/LOCAL_DEPLOYMENT.md) on an isolated Compose application stack. Run the following PowerShell commands from the repository root with your Compose project name and configured origin. The image runs inside the Compose network and calls Nginx at `http://frontend`.

```powershell
$testProject = 'chatbot-core-load'
$env:APP_ORIGIN = 'http://127.0.0.1:8080'
$env:CHATBOT_LOAD_USERNAME = 'load-fixture'
$testDirectory = (Resolve-Path tests/performance).Path
$testPassword = Read-Host 'Dedicated test-account password' -AsSecureString
try {
    $env:CHATBOT_LOAD_PASSWORD = ([System.Net.NetworkCredential]::new('', $testPassword)).Password
    docker run --rm --network "$($testProject)_default" `
        --env APP_ORIGIN --env CHATBOT_LOAD_USERNAME --env CHATBOT_LOAD_PASSWORD `
        --mount "type=bind,source=$testDirectory,target=/suite,readonly" `
        grafana/k6:1.8.3@sha256:2cd9cd09e4119340a122aaf06f30cf3009c19db23b87954909fba0d3eda58e08 `
        run /suite/chat-flow.js
    if ($LASTEXITCODE -ne 0) { throw 'k6 smoke test failed' }
} finally {
    Remove-Item Env:CHATBOT_LOAD_PASSWORD -ErrorAction SilentlyContinue
    $testPassword.Dispose()
}
```

## Release gates

Run the workflow on an approved private GitHub repository. Agree the production workload, security and performance budgets, trusted proxy rate policy and operational ownership. Select a deployment target and verify HTTPS, readiness, backup restore and image rollback there. See the [roadmap](../ROADMAP.md).
