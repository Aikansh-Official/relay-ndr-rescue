# Relay architecture

A single Express process owns SQLite and serves the built React client on loopback. This keeps state transitions and locks in one process. Scaling out would require shared locks, persistent quotas and a worker queue.

```mermaid
flowchart LR
 Desk[React desk] --> API[Express]
 Check[Customer link] --> API
 Examiner[Examiner] --> API
 API --> Rules[Conversation policy]
 Rules --> Local[Local intent classifier]
 Rules -->|Restricted vocabulary| Model[Optional Gemini]
 Rules -->|Approved operation| Store[(Encrypted records in SQLite)]
 Rules --> TMS[Sandbox or replay ledger]
 TMS -->|Read back| Rules
 API --> Checks[Pre-dispatch gate]
 Checks --> Store
 Checks --> CSV[Ready orders CSV]
```

## File map and data

- ui/main.jsx renders authentication, queue, dashboard and operator chat. ui/prevention.jsx handles checks, the customer form and analytics. ui/style.css defines the visual system.
- server/index.js loads settings, key watcher and SQLite. server/app.js owns HTTP boundaries, evaluator sessions and per-case locks. POST /api/eval/conversations takes awb and tms_api_key and returns conversation_id and messages. POST /api/eval/conversations/{id}/messages takes text and returns messages. Each message has text. STOP returns an empty message array.
- server/desk.js handles /api/login, protected /api/desk, synthetic pack import, optional paginated polling every six seconds, one reminder after 30 minutes and escalation 60 minutes later. Polling opens sandbox chats. Replay chats start manually. Timers serve desk cases. Evaluator-only sessions have no outbound channel.
- server/flow.js owns transitions, explicit consent, opt-outs and action verification. server/intent.js compares character trigram sets with authored examples and validates dates in India. server/ai.js accepts only schema-checked suggestions, never consent. messages.js and schedule.js render constrained replies.
- server/tms.js shares a rolling 30-request budget per key, blocks long Retry-After windows and uses the original operation ID across bounded transport retries. A pending operation checks the timeline on later turns. Unknown schemas stay unverified. No separate restart worker retries writes.
- server/store.js encrypts each records(id,data) value with AES-256-GCM and authenticates its ID. Records include desk and evaluator snapshots, recent turns, pending proposals, action IDs, checks, reissue links and replay entries. Provider usage(day,n,tokens) stores aggregate counts. Examiner keys remain in memory for 30 minutes. Restart requires a fresh session.
- test contains isolated API and policy cases. scripts/evaluate.js scores the pack after processing each conversation. scripts/browser.js drives Chrome against a temporary database.

## Hosted runtime
See [Cloudflare deployment](docs/hosting.md) for SQLite Durable Object storage, timer scheduling, secret bindings and operator-authorized trial calls. The loopback and memory-only session details above describe local Node mode. Dispatch routes live in server/checks.js, phone integration in server/voice.js, shared React elements in ui/shared.jsx.
