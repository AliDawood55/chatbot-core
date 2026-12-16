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

The composer includes file attachments and send controls in one panel. Replies have a copy control. When reading earlier messages, use the down-arrow button to return to the latest reply. On desktop, signed-in users can collapse the history sidebar. On mobile, the conversation menu opens it as a drawer.

### Analyze a dataset

Open Ollama on Windows and make the configured model available with `ollama list`. The Compose backend uses `http://host.docker.internal:11434` and `qwen2.5:3b` by default. Set `OLLAMA_URL` and `OLLAMA_MODEL` in `.env` to override them. For a backend running directly in PowerShell, use `OLLAMA_URL=http://127.0.0.1:11434`. Restart and rebuild Compose after changing the stack.

Upload a file, then ask a question in the composer such as “احسب مجموع المبيعات في يناير 2026”. Uploading another file keeps previous reports in the same conversation. Select a file to ask about it or select **General chat** for the existing assistant. For a month that could refer to multiple years, include the year. Signed-in conversations retain the reports and answers after reload. Guest datasets expire after 30 minutes. See the [local planning design](../decisions/ADR-0011-local-dataset-question-planning.md).

You can type a question with the attachment and send them together. The composer clears on send, the file and question appear as one user message, and the report and answer appear in the same transcript. Expand an earlier report from its message to see its charts or download the cleaned file.

Upload a UTF-8 `.md` document up to 256 KiB to preview it in the transcript. Markdown tables are available for numeric analysis. For a document with tables, ask for a summary to discuss its prose. Document answers use the first 12,000 characters and identify the source file and whether the excerpt was truncated. The Markdown download preserves the document with UTF-8 encoding and LF line endings.

Download a completed analysis from its reply. Markdown includes the question, source file and sheet, filters, result table and statistical assumptions. The CSV contains the result rows and provenance with numeric values in a locale-independent format. Download each generated chart from its caption.

Open **Choose an analysis** in a dataset report to run an analysis with selected columns and a chart. The available choices depend on the worksheet profile. Guided analysis runs directly in the data worker. ANOVA and the two-group comparison use permutation tests on independent observations. Regression describes an ordinary least-squares fit on the current sample. Candlesticks require a date column and separate open, high, low and close columns. The chart displays up to the latest 120 candles. [NIST least-squares reference](https://www.itl.nist.gov/div898/handbook/pmd/section4/pmd431.htm)

Signed-in users can open **Settings** to download an analysis and message history as JSON, archive a conversation or restore it from the searchable archive. The JSON includes file names and saved analysis results and omits uploaded file contents and embedded chart images.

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
