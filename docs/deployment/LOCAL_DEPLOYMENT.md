# Run Chatbot Core

## Local Docker stack

Use Windows PowerShell from the repository directory. Copy `.env.example` to `.env` if needed. Set three distinct PostgreSQL passwords in `.env`. Existing PostgreSQL volumes use the passwords from their first initialization. Keep the Compose development settings local.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose --profile app up -d --build --wait
Invoke-RestMethod http://127.0.0.1:8080/health/ready
```

Open [Chatbot Core](http://127.0.0.1:8080) to chat as a guest, sign in, or create an account with a username and recovery email. For local password recovery, request a code on the sign-in page and read it in the [Mailpit inbox](http://127.0.0.1:8025). Compose publishes the inbox on loopback. Set `MAIL_WEB_PORT` to use a different local inbox port.

The command below remains available for operator provisioning. Accounts created by this command can sign in with their username. Self-registration attaches the email used for password recovery.

```powershell
$accountPassword = Read-Host 'Account password (15 or more characters)' -AsSecureString
$chatbotPreviousEncoding = $OutputEncoding
try {
    $OutputEncoding = [System.Text.UTF8Encoding]::new($false)
    ([System.Net.NetworkCredential]::new('', $accountPassword)).Password |
        docker compose --profile app exec -T backend node apps/backend/dist/modules/users/manage.js create ali
} finally {
    $OutputEncoding = $chatbotPreviousEncoding
    $accountPassword.Dispose()
}
```

Open [the local app](http://127.0.0.1:8080). The default external origin is `http://127.0.0.1:8080`. Set `APP_ORIGIN` to the browser origin if you change `APP_PORT`. To stop services and keep PostgreSQL data, run `docker compose --profile app stop`.

### Analyze a dataset

After analysis, the chat report explains the cleaning totals, significant missingness and selected column findings in the interface language. Missing values remain blank and outliers remain in the download for review. Eligible worksheets train an in-memory neural model during analysis. Expand its report to see held-out reconstruction error and any suggested cleaned-row positions. See the [model design and eligibility rules](../decisions/ADR-0010-upload-local-neural-analysis.md).

Choose **Upload dataset** in the guest or signed-in composer, select a `.csv` or `.xlsx` file, then choose **Analyze file**. The report shows row counts before and after cleaning, remaining missing values, column statistics and charts. Download the cleaned file or an individual chart from the report. CSV may use comma, semicolon or tab delimiters and UTF-8 or BOM-marked UTF-16. The first populated row should contain column headers. The worker accepts up to 5 MiB, 25,000 data rows, 100 columns, 300,000 cells and six worksheets. See the [processing rules](../decisions/ADR-0009-python-dataset-analysis.md).

## Local development without an application container

Use Node 24.7.0 or later within the Node 24 series, npm 11, and the PostgreSQL roles described in the [development guide](../development/DEVELOPMENT_GUIDE.md). Set `APP_ORIGIN=http://127.0.0.1:5173` in the backend's environment. Run `npm ci`, `npm run build`, and `npm run db:migrate -w @chatbot-core/backend -- apply`. Invoke `npm run users:manage -w @chatbot-core/backend -- create ali` with the password prompt pipeline above in place of the Docker command. Keep the backend and the development frontend in separate terminals.

```powershell
npm.cmd run start -w @chatbot-core/backend
npm.cmd run dev -w @chatbot-core/frontend
```

Open [Vite on loopback](http://127.0.0.1:5173). Use `CHATBOT_API_TARGET` to point Vite at a different local backend address. To change an existing user's role, run the same management entry point with `set-role ali admin`. An actual role change revokes that user's sessions.

## Verification and release gates

Run `npm test` for the backend and engine. Compile first, then run `npm run test:application -w @chatbot-core/backend` and `node --test apps/frontend/tests/chat.test.mjs` against an isolated database whose name matches `chatbot_core_test_[a-z0-9]+`. The browser test starts Vite by default. Set `CHATBOT_E2E_ORIGIN` to the loopback origin of the isolated Compose stack to test Nginx, the built bundle and SSE. Export the test database settings in the shell and install Chromium with `npx --no-install playwright-core install chromium`. Use a second, fresh database for the migration runner's fixtures. Set `CHATBOT_BACKEND_IMAGE` to a unique image tag for a concurrent local Compose build.

The [Phase 09 record](../phases/PHASE_09.md) includes the isolated Compose checks and instructions for running the local k6 baseline.

An external deployment requires a reviewed HTTPS origin, a TLS termination plan, trusted-proxy controls and rate budgets, secrets provisioning, a database backup and restore rehearsal, plus build and rollback verification against the agreed target. Deploy only the required application services. For real inbox delivery configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USERNAME`, `SMTP_PASSWORD` and an independent `PASSWORD_RESET_SECRET` of at least 32 characters. Production requires authenticated SMTP with TLS. Keep the Mailpit inbox for local development. See [release status](../PROJECT_STATUS.md).
