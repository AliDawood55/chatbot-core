# Dependency policy

Prefer native platform APIs. For a new dependency, document its purpose, alternatives, maintenance, license, security exposure and runtime compatibility. Review transitive changes and commit a generated lockfile with the first dependency change. Use trusted compilers, drivers, security implementations and test tools.

Prohibited choices include Express, NestJS, Fastify, Prisma, Sequelize, TypeORM, Tailwind CSS, Bootstrap, Material UI, LangChain, LlamaIndex, external LLM APIs, prebuilt chatbot templates, prebuilt authentication platforms and application scaffolding generators. Rust requires profiling evidence and an ADR review.

## Phase 01 dependency review

- `typescript@6.0.3` (Apache-2.0) supplies strict type checking and JavaScript emission. Node's built-in type stripping alone provides no static type check. The compiler's Node.js engine range includes Node 24.
- `@types/node@24.19.5` (MIT) supplies declarations maintained for the Node 24 line. It pulls in `undici-types` for native web APIs. Handwritten platform declarations would duplicate that maintenance.

Both packages are backend development dependencies pinned in the npm lockfile. The backend uses only Node.js modules at runtime.
