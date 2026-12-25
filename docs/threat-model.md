# Local pilot threat model

## Executive summary
The highest risks are duplicate shipment changes, exposed keys, unauthorized dispatch eligibility and messages after opt-out. This review assumes one local operator and synthetic data. Public hosting is out of scope by owner decision.

## Scope and assumptions
The host and installed dependencies are trusted. A malicious website, local API caller or bearer-link recipient can submit untrusted text. A user controlling the filesystem can read the encryption key and database.

## System model
See [architecture](../ARCHITECTURE.md) for the diagram. An operator session controls the desk. A customer URL grants one response. Evaluator sessions bind sandbox credentials to one AWB. Model output and TMS responses are untrusted.

## Assets and security objectives
Protect customer details, credentials, confirmation integrity, order readiness and opt-out state. Prevent repeated external effects.

## Attacker model
Attackers may replay requests, guess identifiers, race confirmations or supply malicious instructions. They cannot directly read process memory under these assumptions.

## Entry points and attack surfaces
Login, cookie-authenticated desk actions, public check capabilities, evaluator JSON, external provider output and shipment timelines. The browser receives only the built dist directory. Local data stays outside it.

## Top abuse paths
A leaked check link could falsely confirm an order. A stolen evaluator ID could request changes. A model could propose an incorrect date. A timeout could trigger a duplicate booking.

## Threat model table
| Risk | Control | Residual risk |
|---|---|---|
| High · credentials | Local host/origin checks, HttpOnly strict cookie, opaque sessions and ignored secrets | No TLS locally. Require HTTPS, secure cookies and stronger identity before release |
| High · forged readiness | UUID link, one response, expiry, fresh recheck and server-side export filter | Anyone holding an unused link can answer |
| High · duplicate writes | Per-case lock, proposal token, encrypted pending identity and same-key retry | External deduplication unverified. Single instance only |
| High · PII and prompt abuse | Restricted vocabulary, strict schema, local address processing, consent checks | Authorized desk can see case history. Define retention before real data |
| High · STOP | Save suppression before opt-out call | External failure needs review. Suppression scoped to shipment |
| Medium · resource exhaustion | JSON bounds, quotas, timeouts and short sessions | Storage and retention need limits before public use |

## Criticality calibration
Unauthorized actions and sensitive disclosure are high impact. Temporary local unavailability is medium.

## Focus paths for security review
Review server/app.js, desk.js, ai.js, flow.js, store.js and tms.js on any deployment change. See [tests](test-results.md) for current evidence.
