# Technology stack

| Area | Approved technology |
| --- | --- |
| Browser | React, TypeScript, Vite, native CSS and Fetch |
| Server | Node.js LTS, strict TypeScript, native Node APIs, `node:http`, custom routing and middleware, REST, SSE |
| Storage | PostgreSQL, `pg`, raw parameterized SQL and custom migrations |
| Chatbot | In-repository bilingual NLP and retrieval engine |
| Infrastructure | Docker, Docker Compose, Nginx and GitHub Actions |
| Verification | Node.js test runner, React component testing, PostgreSQL integration tests, Playwright, k6 and defensive security tests |
| Repository | Git, private GitHub repository, npm workspaces, Conventional Commits and Semantic Versioning |

Use Node.js 24 LTS and npm 11 for this foundation. Node 24 meets the documented Vite Node minimum on its supported 22+ line. Confirm actual package engines, peer dependencies, and compatible versions in the introducing phase. See the [Node.js release schedule](https://nodejs.org/en/about/previous-releases), [Vite guide](https://vite.dev/guide/), and [dependency policy](development/DEPENDENCY_POLICY.md).
