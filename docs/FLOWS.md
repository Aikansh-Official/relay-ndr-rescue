# Scheduling

```mermaid
stateDiagram-v2
  [*] --> asking
  asking --> confirm: valid date and slot
  confirm --> asking: declined or invalid
  confirm --> confirm: replacement proposal
  confirm --> pending: explicit consent persisted
  pending --> pending: inconclusive read
  pending --> done: one matching timeline event
  asking --> stopped: STOP
  confirm --> stopped: STOP
  pending --> stopped: STOP
  done --> stopped: STOP
```

STOP suppresses replies even if a previously authorized request is already in flight.
