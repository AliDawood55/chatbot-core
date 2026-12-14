# Data flow

```mermaid
sequenceDiagram
  participant UI as Browser
  participant API as Backend
  participant DB as PostgreSQL
  participant NLP as Chatbot engine
  UI->>API: Submit message
  API->>API: Validate session, CSRF, input and ownership
  API->>DB: Persist message and load context and candidates
  API->>NLP: Rank candidates with bounded context
  NLP-->>API: Return answer or fallback
  API->>DB: Persist response
  API-->>UI: Return result or emit stream completion
```

This is the target flow by Phase 08. Release database connections before CPU-heavy ranking or stream delivery. Authorize stream subscribers against the persisted conversation and define retry and cancellation behavior in [API design](../api/API_DESIGN.md).
