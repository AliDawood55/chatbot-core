# Dependency policy

Prefer native platform APIs. For a new dependency, document its purpose, alternatives, maintenance, license, security exposure and runtime compatibility. Review transitive changes and commit a generated lockfile with the first dependency change. Use trusted compilers, drivers, security implementations and test tools.

Prohibited choices include Express, NestJS, Fastify, Prisma, Sequelize, TypeORM, Tailwind CSS, Bootstrap, Material UI, LangChain, LlamaIndex, external LLM APIs, prebuilt chatbot templates, prebuilt authentication platforms and application scaffolding generators. Rust requires profiling evidence and an ADR review.

## Phase 01 dependency review

- `typescript@6.0.3` (Apache-2.0) supplies strict type checking and JavaScript emission. Node's built-in type stripping alone provides no static type check. The compiler's Node.js engine range includes Node 24.
- `@types/node@24.19.5` (MIT) supplies declarations maintained for the Node 24 line. It pulls in `undici-types` for native web APIs. Handwritten platform declarations would duplicate that maintenance.

Both packages are backend development dependencies pinned in the npm lockfile.

The frontend uses pinned `react-markdown` and `remark-gfm` for CommonMark and GitHub-style tables. The private data worker uses pinned `markdown-it-py` to read Markdown table tokens. Markdown previews render React elements, keep embedded HTML as text, and suppress embedded image loading.

## Phase 02 dependency review

`pg@8.23.1` is the pinned PostgreSQL driver. It supports Node.js 24, pooling, parameter binding and explicit SQL transactions. Node.js has no native PostgreSQL client. `@types/pg@8.23.1` supplies development-only declarations. Migration discovery, ordering, locking and history remain project-owned.

## Phases 03–08 dependency review

- The native `node:crypto` asynchronous Argon2id API supplies password derivation starting with Node 24.7.0. Reuse the maintained Node implementation and its platform builds. Its memory and concurrency costs are bounded in the auth module. See the [Node 24 documentation](https://nodejs.org/download/release/v24.17.0/docs/api/crypto.html#cryptoargon2algorithm-parameters-callback) and [OWASP guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
- `react` and `react-dom` 19.2.8 (MIT) provide UI state and DOM rendering. A native DOM implementation would replace the approved React architecture. `@types/react` and `@types/react-dom` supply development-only declarations. The renderer receives transcript content as text.
- `vite@8.3.8` (MIT) builds the browser assets and provides a loopback development proxy. It supports Node 24. It is a development dependency and its optimization stack includes platform-specific Rolldown binaries. The runtime serves compiled static files.
- `playwright-core@1.61.1` (Apache-2.0) runs a real browser for keyboard, responsive layout, and session tests. Node Fetch supports API tests, while the browser supplies DOM, cookies, and accessibility locators. Chromium runs in isolation from the user's browser profile and is a test dependency.

## Phase 09 dependency review

Grafana k6 1.8.3 (AGPL-3.0) runs only in a disposable Docker container during local performance testing. The upstream image is pinned to its verified digest in the [performance instructions](../phases/PHASE_09.md). Node's test runner covers functional behavior. k6 adds virtual-user scheduling, request percentiles and measured thresholds. It runs supplied scripts with access to test-account credentials, so use a dedicated account on an isolated stack. The application images and npm workspaces have no k6 dependency. See [upstream source and releases](https://github.com/grafana/k6).

## Guest access and recovery

`nodemailer@10.6.7` (MIT-0) implements SMTP transport, authenticated delivery and TLS on Node 24. It avoids maintaining an in-house SMTP implementation. `@types/nodemailer@8.0.2` (MIT) supplies development-time declarations. Both versions are pinned in the npm lockfile. Production transport requires TLS and sets short network timeouts. The application hands the library the normalized destination, configured sender and recovery message, with file and URL access disabled. See the [SMTP transport documentation](https://nodemailer.com/smtp).

Mailpit v1.27.10 (MIT) runs as a local Docker SMTP sink with a loopback inbox. It allows browser tests to verify SMTP delivery without using external mail services. See [Mailpit documentation](https://mailpit.axllent.org/docs/).

## Dataset analysis

The private worker uses Python 3.13, `openpyxl` 3.1.5 (MIT) to read and export XLSX, `defusedxml` 0.7.1 (PSF) to harden XML parsing, and `matplotlib` 3.10.8 (PSF-compatible) for headless PNG rendering. CSV parsing and statistics use Python's standard library. Handwritten XLSX parsing or browser-only charts would duplicate these maintained capabilities. The [worker requirements](../../apps/data-worker/requirements.txt) pin direct and transitive dependencies. XLSX inputs have archive and table limits. Charts are rendered locally without a GUI or external rendering service. See [openpyxl workbook options](https://openpyxl.readthedocs.io/en/stable/tutorial.html).
