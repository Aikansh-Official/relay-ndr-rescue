# Customer and desk flows

```mermaid
flowchart TD
 Order[Manual pre-dispatch entry] --> Link[One-use response link]
 Link --> Ready{All applicable answers yes?}
 Ready -->|Yes| Valid{Still current?}
 Valid -->|Yes| Export[Ready manifest]
 Ready -->|No| Hold[Desk review]
 Valid -->|No| Hold
 Hold --> Fix[Resolve issue and reissue]
 Fix --> Link
 Link -->|No reply| Exclude[Keep off manifest]
```

```mermaid
flowchart TD
 Feed[Failed delivery] --> Open[Reason-specific chat]
 Open -->|No reply| Reminder[One reminder]
 Reminder -->|No reply| Desk[Human takeover]
 Open --> Intent[Local intent or masked Gemini suggestion]
 Intent --> Validate[Validate fields and serviceability]
 Validate --> Consent[Confirm exact proposal]
 Consent -->|Changed mind| Intent
 Consent -->|Yes| Persist[Persist pending action and ID]
 Persist --> Write[POST with stable key]
 Write --> Verify[GET shipment timeline]
 Verify -->|One matching event| Done[Resolved]
 Verify -->|Uncertain| Pending[Wait for recheck]
 Pending --> Verify
 Open -->|STOP| Suppress[Suppress locally and request opt-out]
 Desk -->|Explicit resume| Open
```

STOP has priority even during human takeover. An already authorized write in flight cannot be recalled.

## Reviewer access

```mermaid
flowchart LR
  Login[Try Demo or public password] --> Session[Fresh eight-hour session]
  Session --> Replay[Isolated replay desk]
  Replay --> Link[Customer check link]
  Link --> Replay
  Replay --> End[Sign out or expiry]
  End --> Cleanup[Remove links and records]
  Operator[Private password] --> Desk[Operator desk]
```
