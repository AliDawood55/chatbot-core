# Project status

A locally verified application now covers phases 03 through 08. It includes database-backed identity, private chat history, Arabic and English UI, a grounded retrieval engine, bounded conversation context, feedback, and SSE delivery. See the [local verification record](phases/PHASE_03_08.md) and [setup guide](deployment/LOCAL_DEPLOYMENT.md). Prior [Phase 02](phases/PHASE_02.md) and [Phase 01](phases/PHASE_01.md) records remain available.

## Conversation history features

The [conversation API](api/API_DESIGN.md) and the bilingual chat interface support title and transcript search and conversation renaming. PostgreSQL integration covered search pagination, account isolation, CSRF and rename persistence. Chromium exercised the controls across desktop and mobile through Vite and Compose Nginx, including 31 search results, a superseded search, keyboard cancellation, retry after a failed rename and persistence after reload. See the [conversation history design and checks](development/FRONTEND_HISTORY_PLAN.md).

## Guest access and account recovery

Guests can close the sign-in invitation and chat without making an account. The bilingual interface provides separate login, registration and recovery pages. PostgreSQL integration verified that reset codes expire after 60 seconds, are single-use, reject excess attempts and revoke the old sessions after a password change. Chromium exercised registration, SMTP delivery to the local inbox, recovery and sign-in with the new password through Nginx. See the [account recovery decision](decisions/ADR-0008-guest-access-and-password-recovery.md) and [local guide](deployment/LOCAL_DEPLOYMENT.md).

## Frontend experience

The guest chat uses a full-width layout on desktop and mobile. Guests and signed-in users share the same welcome screen, typography, message styles and controls. The mobile history drawer moves focus inside while open and returns focus on close. Account pages provide a password visibility control and an editable address during recovery. Browser checks cover Arabic RTL and English LTR, desktop and narrow widths, retry after a guest send fails, and the existing account and conversation workflows.

## Dataset analysis

Guests and signed-in users can upload CSV and XLSX from the composer. A private Python worker produces cleaned files, worksheet profiles, data-quality counts and PNG charts. Browser verification exercises upload and download through Nginx. See the [dataset analysis decision](decisions/ADR-0009-python-dataset-analysis.md) and [local usage guide](deployment/LOCAL_DEPLOYMENT.md).

The dataset report now explains cleaning and findings in Arabic or English. It supports Arabic numeric inference, mixed-column reporting, Excel error cells and numeric outlier review. Eligible worksheets train and evaluate an isolated autoencoder during analysis. See the [training design and limits](decisions/ADR-0010-upload-local-neural-analysis.md).

Verification passed six Python dataset tests, 19 Node tests and the Chromium suite on an isolated Compose stack. The browser exercised Arabic CSV analysis, a training-eligible upload, and English XLSX worksheet selection and download through Nginx.

## Phase 00 verification

- Compared all 71 requested directories and required files against the brief. Confirmed tracked empty-directory placeholders.
- Parsed all six JSON files and resolved all four workspaces using `npm.cmd pkg get name --workspaces`.
- Resolved relative Markdown links and confirmed that the Arabic guide contains Arabic text.
- Verified representative ignored paths and the trackable `.env.example` exception.
- Screened staged content for common secret patterns and checked whitespace with `git diff --cached --check`.

## Release status

The full Compose application passed local verification, including Chromium through Nginx, a k6 smoke baseline, a restore to a separate PostgreSQL volume and a backend image rollback and roll-forward on an isolated stack. The backend logs HTTP timings by route template, PostgreSQL pool usage and SSE stream outcomes. Integration checks verified the pool counters, stream cleanup and route redaction. The CI workflow runs migration fixtures and the complete application in separate Compose projects. See the [Phase 09 verification record](phases/PHASE_09.md).

Phases 09 and 10 remain open for release. The configured GitHub repository is public, while the [Git workflow](development/GIT_WORKFLOW.md) requires a private repository. Hosted CI execution, production workload and security budgets, and HTTPS, restore and rollback on the selected deployment target remain release gates. See the [roadmap](ROADMAP.md).
