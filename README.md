# Relay · Dellivery operations

Synthetic pilot for the AccioJob NDR challenge. The desk can intervene before loading an order and recover a shipment after a failed attempt. [Open the hosted pilot](https://relay-ndr-rescue.aikanshkatiyar.workers.dev) · [Hosting and trial calls](docs/hosting.md). No competition submission.

## Try it

Node 24.18 and npm. Run npm ci and npm run build. For a fresh checkout, copy .env.example to .env and set a random DESK_PASSWORD. Extract the [organizer pack](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797841775583-dellivery_pack_v1.1.zip) directly into .private/pack. Leave TMS_API_KEY blank for pilot replay. Start with npm start, visit http://127.0.0.1:3000 and enter DESK_PASSWORD from your local .env. Never share that file.

1. Select New check. Enter a synthetic reference, day, slot and payment type. Open Customer view in the same browser, answer No for availability and return to the desk. The manifest omits this order.
2. Resolve the issue manually, then Review and recheck with an agreed slot. Confirm all answers via the new link. Export ready CSV to verify eligibility. The links are bearer capabilities valid for up to 24 hours. The order remains outside the export until a positive response. No courier gets a message or an automatic instruction.
3. Open NDR queue, choose an unreachable case and start a chat. Try a valid weekday such as an ISO date followed by “morning”, then confirm. Try Take over before confirmation on a second case. Local bookings use a separate replay ledger. A PIN appearing in the dataset is a replay proxy only.

## Configuration

- DESK_PASSWORD protects operator routes. Session lasts eight hours or until restart.
- ENABLE_EVAL_HOOKS=true enables the two examiner routes. They always require a genuine sandbox key at conversation creation.
- TMS_API_KEY selects the dedicated operator sandbox instead of replay. Only use a synthetic tenant. Live schemas remain unverified.
- GEMINI_API_KEY or an ignored key.txt containing only a free-tier key enables optional Gemini 3.1 Flash-Lite fallback. The app watches key.txt. Calls are capped at 20 reservations per IST day across the local instance. A cap cannot guarantee free billing. Only use a non-billed project. Without credentials the desk uses local classification and rules.
- Preserve pilot.sqlite together with .private/storage.key for restarts. Never publish either.

## Verification and limits

npm test runs deterministic tests. npm run evaluate needs the pack. npm run browser needs a built frontend, Chrome and the pack. It starts an isolated in-memory replay.

[Architecture](ARCHITECTURE.md) · [Flows](docs/FLOWS.md) · [Discovery](docs/discovery.md) · [Status](docs/requirements.md) · [Test evidence](docs/test-results.md) · [Security](docs/threat-model.md) · [AI assistance](docs/ai-usage.md)

No real delivery feed before the first attempt, customer messaging gateway, verified live TMS writes, billing data, brand policy management or verified live phone calls. The pre-dispatch workflow requires manual order entry and distribution of check links. Model configuration alone does not prove provider availability.


