# API design

| Planned endpoint | Access | Phase |
| --- | --- | --- |
| `GET /health/live`, `GET /health/ready` | Probes with minimal output | 01, 02 dependency checks |
| `POST /api/v1/session` | Public, rate limited, login CSRF protection | 03 |
| `GET /api/v1/session`, `DELETE /api/v1/session` | Authenticated | 03 |
| `GET /api/v1/conversations`, `POST /api/v1/conversations` | Authenticated | 04 |
| `GET /api/v1/conversations/{id}`, `DELETE /api/v1/conversations/{id}` | Owner | 04 |
| `GET /api/v1/conversations/{id}/messages`, `POST /api/v1/conversations/{id}/messages` | Owner | 04 |
| `POST /api/v1/messages/{id}/feedback` | Owner of the associated conversation | 06 |
| `GET /api/v1/conversations/{id}/responses/{responseId}/events` | Owner, session checked on connect | 08 |

SSE uses `text/event-stream` with data, completion and error events, heartbeats, and cancellation on disconnect. Persist the completed response before signaling completion and make it available over REST after stream interruption. Specify replay and retry rules before enabling reconnections. Disable proxy buffering for streams and introduce WebSocket only if bidirectional requirements justify it. See [conventions](API_CONVENTIONS.md).
