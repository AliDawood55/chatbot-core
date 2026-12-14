# API conventions

Version public resource paths under `/api/v1` and reserve a new major path for breaking contracts. Use JSON and UTC timestamps, bounded cursor pagination, stable identifiers, and server-provided request IDs. Validate bodies, path parameters and queries at the boundary.

Use 200 for successful retrieval, 201 with Location for creation, 204 for successful deletion, 400 for invalid input, 401 for missing or expired identity, 403 for forbidden operations, 404 for missing or concealed resources, 409 for conflicts, 429 for rate limiting and 500 for unexpected faults. Return a stable error envelope such as `{"error":{"code":"INVALID_INPUT","message":"Invalid request","requestId":"example"}}`. Keep stack traces and internal details in restricted logs. Apply [security controls](../security/SECURITY_ARCHITECTURE.md) to authenticated and state-changing endpoints.
