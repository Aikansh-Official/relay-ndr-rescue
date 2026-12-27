# Relay architecture

Cloudflare Workers serves the React build and forwards API requests to one SQLite Durable Object. The object runs Express and keeps per-case locks together. Local development runs the same handlers in Node with a SQLite file. Multiple independent instances would require shared locks and quotas.

```mermaid
flowchart LR
 Desk[React desk] --> Edge[Cloudflare Worker]
 Check[Customer link] --> Edge
 Examiner[Examiner] --> Edge
 Edge --> API[Express in Durable Object]
 Alarm[Alarm and cron] --> API
 API -->|Reserved trial reminder| Voice[Twilio]
 Voice -->|Fetch fixed voice.xml| Edge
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

## Confirmation and lost responses

The classifier suggests intent. Policy owns validation, PIN checks, consent and side effects. An ambiguous response cannot authorize a booking. A missing receipt keeps the operation pending.

```mermaid
sequenceDiagram
    participant C as Customer
    participant P as Policy
    participant DB as SQLite
    participant T as Sandbox
    C->>P: Confirm current proposal
    P->>DB: Save pending operation ID and plan
    P->>T: Request action with stable ID
    alt Transport response lost
        P->>T: Bounded retry with same ID
    else Response received
        T-->>P: Receipt
    end
    P->>T: Read shipment and timeline
    alt Matching action verified
        P->>DB: Save verified outcome
    else Missing or conflicting evidence
        P->>DB: Keep pending for later reconciliation
    end
```

The observed reattempt schema requires matching shipment status, next date and slot, and one matching timeline event. Multiple reattempt entries stay unverified. Provider deduplication after a lost response has only been tested with fixtures.

## Hosted runtime

The active object name is `relay-trial`. Changing it selects separate storage, including a separate call reservation. Keep it stable. The Worker checks the request origin and serves a fixed voice script without reading shipment data. A scheduled alarm rechecks eligibility, reserves the one trial attempt before dialing and polls the provider for status. Ringing never marks a shipment resolved.

See [Cloudflare deployment](docs/hosting.md) for SQLite Durable Object storage, timer scheduling, secret bindings and operator-authorized trial calls. The loopback and memory-only session details above describe local Node mode. Dispatch routes live in server/checks.js, phone integration in server/voice.js, shared React elements in ui/shared.jsx.

## Public demo boundary

Both Try Demo and manual entry of the reserved public password `relay-demo` create a fresh session in server/demo.js. The server hashes a random HTTP-only cookie to select the workspace. SQLite stores the digest and deadline in demos, and maps each customer link to its workspace in demo_links. Encrypted record IDs include the workspace prefix. A customer link authorizes one check only.

Each workspace runs the same desk handlers with its own conversation state, notices and replay ledger. It receives no Twilio, Gemini or TMS credentials. Timers advance on desk refresh. The Worker cleans expired sessions on its scheduled tick. Sign-out removes the session, links and records. The separate examiner API still requires its own sandbox credential.
