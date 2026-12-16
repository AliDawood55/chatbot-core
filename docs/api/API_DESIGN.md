# API design

Dataset conversations use `POST /api/v1/datasets/analyze`, `POST /api/v1/datasets/ask`, `GET /api/v1/datasets/history`, and `GET /api/v1/datasets/history/{id}`. Signed-in clients send `X-Dataset-Conversation` with their conversation ID and the session CSRF token for writes. Guests send a random UUID in `X-Dataset-Guest` and the guest CSRF token for writes. The ask body specifies the active dataset ID, question and reply language. The reply includes each operation, dataset, sheet, filters, matched rows, missing values, results, and any chart. See the [dataset planning design](../decisions/ADR-0011-local-dataset-question-planning.md).

| Endpoint | Access | Phase |
| --- | --- | --- |
| `GET /health`, `GET /api/v1/health` | Public process liveness probes | 01, implemented |
| `GET /api/v1` | Public API metadata | 01, implemented |
| `GET /health/ready` | Database connectivity probe | 02, implemented |
| `GET /api/v1/session/csrf`, `POST /api/v1/session` | Public. Sign-in is rate limited and requires login CSRF proof. | 03 |
| `GET /api/v1/session`, `DELETE /api/v1/session` | Authenticated. Deletion requires session CSRF proof. | 03 |
| `POST /api/v1/accounts` | Public with login CSRF proof. Creates a standard user with username, email and password. | Account access |
| `POST /api/v1/password-reset/requests`, `POST /api/v1/password-reset/confirm` | Public with login CSRF proof. Confirmation requires the emailed code. | Account access |
| `POST /api/v1/guest/replies` | Public with login CSRF proof. Guest reply without stored history. | Account access |
| `POST /api/v1/datasets/analyze` | Guests and signed-in users with login CSRF proof. Returns cleaned data, profiles and charts. | Dataset analysis |
| `GET /api/v1/conversations`, `POST /api/v1/conversations` | Authenticated. Listing supports optional history search. | 04 |
| `GET /api/v1/conversations/{id}`, `PATCH /api/v1/conversations/{id}`, `DELETE /api/v1/conversations/{id}` | Owner | 04 |
| `GET /api/v1/conversations/{id}/messages`, `POST /api/v1/conversations/{id}/messages` | Owner | 04 |
| `GET /api/v1/conversations/{id}/messages/{messageId}` | Owner | 08 |
| `POST /api/v1/messages/{id}/feedback` | Owner of the associated conversation | 06 |
| `GET /api/v1/conversations/{id}/responses/{responseId}/events` | Owner, session checked on connect | 08 |

Both liveness endpoints return `{"status":"ok","probe":"liveness"}` independently of PostgreSQL. The API root returns `{"service":"chatbot-core","version":"v1"}`. Readiness runs a bounded `SELECT 1` through the runtime pool and returns `{"status":"ok","probe":"readiness"}` with HTTP 200 when the probe succeeds. If PostgreSQL is unavailable or unconfigured, it returns HTTP 503 with `SERVICE_UNAVAILABLE` in the standard error envelope. This probe checks connectivity and query execution.

## Sessions

Sign-in starts with `GET /api/v1/session/csrf`, which returns a CSRF token and sets its matching HttpOnly login cookie. Send the token as `X-CSRF-Token` and submit `{username, password}` to `POST /api/v1/session`. The response provides `{user, csrfToken}` and sets a new session cookie. The CSRF token for later writes is available again through `GET /api/v1/session`. Browser writes require the configured `Origin`. Logout returns 204 and revokes the current session.

## Guest access and recovery

Self-registration accepts `{username, email, password}` and returns HTTP 201 with `{username}`. Guest replies accept `{content, language, previousKnowledgeId?}` and return `{text, knowledgeId}`. The knowledge ID supports follow-ups within the guest tab.

Request a recovery email with `{email}` and expect HTTP 202 with `{expiresIn: 60}`. Confirm a reset with `{email, code, password}` and expect HTTP 204. The code is an eight-digit string, expires at the server and can be used once. The user must sign in again after recovery. See the [account access decision](../decisions/ADR-0008-guest-access-and-password-recovery.md).

## Conversations and answers

For dataset analysis send the file bytes as `application/octet-stream` and set `X-Dataset-Format` to `csv` or `xlsx`. The response contains a base64-encoded cleaned file, the format, and worksheet reports. Each worksheet report includes cleaning counts, column profiles, a preview and base64-encoded PNG charts. HTTP 413 means the input, table or output exceeds the supported bounds. HTTP 422 means the file is empty or invalid. Reports are scoped to the current tab. See the [dataset analysis decision](../decisions/ADR-0009-python-dataset-analysis.md).

Create a conversation with `{title}`. Add a turn with `{content, language}`, where language is optional and accepts `ar` or `en`. The successful POST returns `{message, reply}`. Each message has an ID, an ordered position, a role, content, and a UTC timestamp. Both messages commit together. Send `{rating: 1}` or `{rating: -1}` to the feedback route for an assistant reply. Submitting a new rating replaces the previous rating.

Conversation and message listings return `{items, nextCursor}`. Pass the returned cursor unchanged in `cursor`. Set `limit` to an integer from 1 to 100. Conversations sort newest first by creation time and ID. Messages sort by descending position. The client presents those messages in chronological order. Cross-account resource requests return 404.

Rename a conversation with `PATCH /api/v1/conversations/{id}` and a JSON body of `{title}`. The title follows the creation rules and is trimmed before storage. A successful rename returns HTTP 200 and `{conversation}` with the original ID and creation timestamp. The mutation requires the session CSRF token and configured Origin.

Pass one `q` parameter to `GET /api/v1/conversations` to filter the owner's history. The server matches a literal substring in titles and stored messages, including Arabic, with case-insensitive matching for text with letter case. Matches return conversation summaries in normal history order. Surrounding whitespace is trimmed. Empty terms, duplicate parameters, null characters, and terms longer than 120 Unicode code points return HTTP 400. Omit `q` to list the full history. Use the same `q` with each `nextCursor`, and restart pagination when the term changes.

## Streaming

Open `GET /api/v1/conversations/{id}/responses/{responseId}/events` using the stored assistant reply ID. The stream begins with a connection comment, emits numbered `delta` events carrying JSON `{text}`, and finishes with `complete` carrying `{id}`. A client can reconnect with `Last-Event-ID` to receive events following that ID. The stream is bounded, and closing it releases its quota. The stored reply remains available through REST on cancellation or interruption. The Compose Nginx configuration disables proxy buffering for API traffic. See [conventions](API_CONVENTIONS.md).
