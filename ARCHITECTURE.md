# Architecture and file map

One Node process keeps confirmation checks and SQLite transitions together. A persistent volume will be required for deployment. Multi-instance operation would need shared locking and session management.

```mermaid
flowchart LR
  Client --> App[Express evaluator routes]
  App --> Intent[Local intent classifier]
  Intent --> Policy[IST and consent checks]
  Policy --> DB[(SQLite)]
  DB --> Write[Idempotent POST]
  Write --> Check[Independent shipment GET]
  Check --> App
```

- server/index.js opens pilot.sqlite and binds localhost.
- server/app.js validates POST /api/eval/conversations with awb and tms_api_key, returning conversation_id and messages. POST /api/eval/conversations/{id}/messages accepts text and returns messages containing text objects.
- server/intent.js uses character trigram cosine similarity against authored examples. Rules extract one date and slot. Only explicit confirmation can authorize a write.
- server/messages.js renders constrained multilingual replies.
- server/tms.js owns the fixed HTTPS origin and provisional response parsing.
- test/pilot.test.js exercises policy and HTTP routes.

SQLite cases stores a hashed key/AWB reference and JSON snapshot with language, state, proposal identity, plan and pending operation ID. Session UUIDs hold access to the corresponding API client for 30 minutes in memory. Restart requires opening a new session. Pending requests only recheck the timeline. No automatic resend yet. Full turn history and reconciliation workers remain planned.

## Trust boundaries

Treat session IDs as bearer secrets. The server limits body size and IP request rates, rejects unknown fields and redirects, and never passes customer text to an external provider. No raw turns or credentials go into SQLite. Before public exposure, verify actual tenant binding and timeline schemas, per-key quotas, retention, STOP propagation, abuse controls and recovery after restart.
