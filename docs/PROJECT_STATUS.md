# Project status

A locally verified application now covers phases 03 through 08. It includes database-backed identity, private chat history, Arabic and English UI, a grounded retrieval engine, bounded conversation context, feedback, and SSE delivery. See the [local verification record](phases/PHASE_03_08.md) and [setup guide](deployment/LOCAL_DEPLOYMENT.md). Prior [Phase 02](phases/PHASE_02.md) and [Phase 01](phases/PHASE_01.md) records remain available.

## Conversation history features

The [conversation API](api/API_DESIGN.md) and the bilingual chat interface support title and transcript search and conversation renaming. PostgreSQL integration covered search pagination, account isolation, CSRF and rename persistence. Chromium exercised the controls across desktop and mobile through Vite and Compose Nginx, including 31 search results, a superseded search, keyboard cancellation, retry after a failed rename and persistence after reload. See the [conversation history design and checks](development/FRONTEND_HISTORY_PLAN.md).

## Guest access and account recovery

Guests can close the sign-in invitation and chat without making an account. The bilingual interface provides separate login, registration and recovery pages. PostgreSQL integration verified that reset codes expire after 60 seconds, are single-use, reject excess attempts and revoke the old sessions after a password change. Chromium exercised registration, SMTP delivery to the local inbox, recovery and sign-in with the new password through Nginx. See the [account recovery decision](decisions/ADR-0008-guest-access-and-password-recovery.md) and [local guide](deployment/LOCAL_DEPLOYMENT.md).

## Frontend experience

The guest chat uses a full-width layout on desktop and mobile. Guests and signed-in users share the same welcome screen, typography, message styles and controls. The mobile history drawer moves focus inside while open and returns focus on close. Account pages provide a password visibility control and an editable address during recovery. Browser checks cover Arabic RTL and English LTR, desktop and narrow widths, retry after a guest send fails, and the existing account and conversation workflows.

The shared composer puts attachments, send and stop controls together. The conversation view offers reply copying and a jump to the latest message while preserving the reading position when scrolled back. The desktop sidebar can collapse. Chromium covered clipboard, scroll navigation and sidebar interactions in addition to the existing file and chat workflows.

## Dataset analysis

Guests and signed-in users can upload CSV and XLSX from the composer. A private Python worker produces cleaned files, worksheet profiles, data-quality counts and PNG charts. Browser verification exercises upload and download through Nginx. See the [dataset analysis decision](decisions/ADR-0009-python-dataset-analysis.md) and [local usage guide](deployment/LOCAL_DEPLOYMENT.md).

The dataset report now explains cleaning and findings in Arabic or English. It supports Arabic numeric inference, mixed-column reporting, Excel error cells and numeric outlier review. Eligible worksheets train and evaluate an isolated autoencoder during analysis. See the [training design and limits](decisions/ADR-0010-upload-local-neural-analysis.md).

Verification passed six Python dataset tests, 19 Node tests and the Chromium suite on an isolated Compose stack. The browser exercised Arabic CSV analysis, a training-eligible upload, and English XLSX worksheet selection and download through Nginx.

Dataset conversations support several uploads and an active file selector. Signed-in history persists files and dataset answers in PostgreSQL. Ollama interprets questions using bounded context, and the Python worker validates the data types and executes aggregations, descriptive statistics, correlation and two-group comparisons. See the [local planning design](decisions/ADR-0011-local-dataset-question-planning.md).

Verification passed eight Python dataset tests, 19 Node tests and Chromium on an isolated Compose stack. A local `qwen2.5:3b` smoke test returned the expected Arabic monthly totals of 50 and 25, reused the period in a follow-up, and returned both totals in one comparison. The local Compose stack applied migration 000005 and passed readiness.

The composer grows with its content, limits its height, and scrolls internally. The welcome screen shows the available file workflows. Markdown renders in assistant replies and uploaded document previews, and uploaded tables use the existing analysis pipeline. Verification passed 11 Python tests, 21 Node tests, Chromium checks for composer sizing and safe Markdown rendering, and a live Markdown question and table total after migration 000006.

Completed dataset answers can export a Markdown report, a UTF-8 CSV of result rows, and any generated chart as PNG. Chromium verified both report downloads, date boundaries, numeric precision, and spreadsheet formula protection in text cells.

Dataset reports suggest guided statistical operations from worksheet column types. The worker supports one-way permutation ANOVA, simple linear regression, grouped box plots and OHLC candlesticks. Signed-in conversation settings support archive, restore and JSON export. Local verification included 13 Python tests, 21 Node tests, and a Chromium suite covering guided plots, archive, restore and JSON download. Full-size smoke runs exercised ANOVA, regression and 1,410 valid market candles. Fourteen ignored synthetic data files supplied sixteen worksheet-specific training runs. All sixteen had lower held-out reconstruction error than the constant baseline.

## Phase 00 verification

- Compared all 71 requested directories and required files against the brief. Confirmed tracked empty-directory placeholders.
- Parsed all six JSON files and resolved all four workspaces using `npm.cmd pkg get name --workspaces`.
- Resolved relative Markdown links and confirmed that the Arabic guide contains Arabic text.
- Verified representative ignored paths and the trackable `.env.example` exception.
- Screened staged content for common secret patterns and checked whitespace with `git diff --cached --check`.

## Release status

The full Compose application passed local verification, including Chromium through Nginx, a k6 smoke baseline, a restore to a separate PostgreSQL volume and a backend image rollback and roll-forward on an isolated stack. The backend logs HTTP timings by route template, PostgreSQL pool usage and SSE stream outcomes. Integration checks verified the pool counters, stream cleanup and route redaction. The CI workflow runs migration fixtures and the complete application in separate Compose projects. See the [Phase 09 verification record](phases/PHASE_09.md).

Phases 09 and 10 remain open for release. The configured GitHub repository is public, while the [Git workflow](development/GIT_WORKFLOW.md) requires a private repository. Hosted CI execution, production workload and security budgets, and HTTPS, restore and rollback on the selected deployment target remain release gates. See the [roadmap](ROADMAP.md).
