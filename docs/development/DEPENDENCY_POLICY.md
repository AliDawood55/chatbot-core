# Dependency policy

Prefer native platform APIs. For a new dependency, document its purpose, alternatives, maintenance, license, security exposure and runtime compatibility. Review transitive changes and commit a generated lockfile with the first dependency change. Use trusted compilers, drivers, security implementations and test tools.

Prohibited choices include Express, NestJS, Fastify, Prisma, Sequelize, TypeORM, Tailwind CSS, Bootstrap, Material UI, LangChain, LlamaIndex, external LLM APIs, prebuilt chatbot templates, prebuilt authentication platforms and application scaffolding generators. Rust requires profiling evidence and an ADR review.
