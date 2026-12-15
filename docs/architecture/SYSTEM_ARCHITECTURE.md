# System architecture

```mermaid
flowchart LR
  Browser -->|HTTPS| Nginx
  Nginx -->|Static assets| React
  Nginx -->|REST and SSE| Backend["Node.js modular monolith"]
  Backend --> Engine["Chatbot engine package"]
  Backend --> PostgreSQL
  Backend --> Python["Python dataset worker"]
```

Nginx serves the React bundle and proxies same-origin API requests to the modular monolith. PostgreSQL is private to the deployment network. The backend owns business modules and storage integration. See [components](COMPONENTS.md) and [data flow](DATA_FLOW.md).

Uploads from the chat composer reach a stateless Python worker on a private Compose network. The Node backend owns the upload boundary and returns the cleaned file, profiles and charts to the active browser session. See the [dataset analysis decision](../decisions/ADR-0009-python-dataset-analysis.md).

Deploy with Docker and Compose. Validate environment inputs on startup. Expose liveness for the process and readiness for dependencies. Emit structured logs with request IDs and collect request latency, error, pool, and stream metrics. Pin build inputs and use the npm lockfile once introduced. See [deployment milestones](../ROADMAP.md) and [architecture decisions](../decisions/ADR-0005-modular-monolith.md).
