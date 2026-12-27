# Relay · Dellivery operations

Synthetic pilot for the AccioJob NDR challenge. The desk can intervene before loading an order and recover a shipment after a failed attempt. [Open the hosted pilot](https://relay-ndr-rescue.aikanshkatiyar.workers.dev) · [Hosting and trial calls](docs/hosting.md). No competition submission.

[![Watch Relay in 23 seconds. A delivery truck leaves in ten minutes.](docs/media/relay.jpg)](https://raw.githubusercontent.com/Aikansh-Official/relay-ndr-rescue/main/docs/media/relay.mp4)

[**▶ Watch the 23-second demo**](https://raw.githubusercontent.com/Aikansh-Official/relay-ndr-rescue/main/docs/media/relay.mp4) · [English captions](docs/media/relay.srt)

Narration generated with [ElevenLabs](https://elevenlabs.io) using George. Music by [Sascha Ende](https://ende.app), *Happy Beats / Business Moves Vol. 1*, edited and mixed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Reviewer walkthrough

[Open Relay](https://relay-ndr-rescue.aikanshkatiyar.workers.dev) and click **Try Demo**. For manual entry, type **`relay-demo`** in the desk password field and click **Open workspace**. No username, personal API key or private password is needed.

Each sign-in starts a fresh replay with 2,000 masked synthetic deliveries. Use invented details only. You can try the queue, chat, takeover, customer links, analytics and CSV export. Changes survive refresh until sign-out or eight hours. Demo links expire with the session. Calls, external AI and live shipment changes are disabled in the demo. The separate [examiner API](ARCHITECTURE.md) requires the examiner's sandbox key.

Start with a customer who will be away tomorrow. A negative readiness check keeps their order off the dispatch CSV until a fresh check passes. If a delivery already failed, the chat asks the customer to confirm a specific change before scheduling another attempt. Hindi and Tamil replies use native scripts.

## Local setup

```powershell
npm ci
npm run build
Copy-Item .env.example .env
```


Node 24.18 and npm. Set a random DESK_PASSWORD. Extract the [organizer pack](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797841775583-dellivery_pack_v1.1.zip) directly into .private/pack. Leave TMS_API_KEY blank for pilot replay. Start with npm start, visit http://127.0.0.1:3000 and choose Try Demo or enter DESK_PASSWORD from your local .env. Never share that file.

1. Select New check. Enter a synthetic reference, day, slot and payment type. Open Customer view in the same browser, answer No for availability and return to the desk. The manifest omits this order.
2. Resolve the issue manually, then Review and recheck with an agreed slot. Confirm all answers via the new link. Export ready CSV to verify eligibility. The links are bearer capabilities valid for up to 24 hours. The order remains outside the export until a positive response. No courier gets a message or an automatic instruction.
3. Open NDR queue, choose an unreachable case and start a chat. Try a valid weekday such as an ISO date followed by “morning”, then confirm. Try Take over before confirmation on a second case. Local bookings use a separate replay ledger. A PIN appearing in the dataset is a replay proxy only.

## Configuration

- DESK_PASSWORD protects operator routes. Keep it private and distinct from the reserved public login `relay-demo`. Session lasts eight hours or until restart.
- ENABLE_EVAL_HOOKS=true enables the two examiner routes. They always require a genuine sandbox key at conversation creation.
- TMS_API_KEY selects the dedicated operator sandbox instead of replay. Only use a synthetic tenant. Shipment read-back has been checked for a confirmed reattempt.
- GEMINI_API_KEY or an ignored key.txt containing only a free-tier key enables optional Gemini 3.1 Flash-Lite fallback. The app watches key.txt. Calls are capped at 20 reservations per IST day across the local instance. A cap cannot guarantee free billing. Only use a non-billed project. Without credentials the desk uses local classification and rules.
- Preserve pilot.sqlite together with .private/storage.key for restarts. Never publish either.

## Verification and limits

npm test runs deterministic tests. npm run evaluate needs the pack. npm run browser needs a built frontend, Chrome and the pack. It starts an isolated in-memory replay. Run `node scripts/demo-browser.js` to check the public login and isolated customer journeys locally.

[Architecture](ARCHITECTURE.md) · [Flows](docs/FLOWS.md) · [Discovery](docs/discovery.md) · [Status](docs/requirements.md) · [Test evidence](docs/test-results.md) · [Security](docs/threat-model.md) · [AI assistance](docs/ai-usage.md)

## Release checks · 27 December 2026

- Build and 22 tests passed. Chrome checks passed locally and on Cloudflare. Local replay matched 292/300 conversations. Eight address cases used PINs absent from the replay data.
- The hosted evaluator proposed a new delivery slot and checked a serviceable PIN. A separate local run wrote one confirmed sandbox reattempt and an independent read verified the timeline. Other write types still need live verification.
- One trial reminder rang and ended unanswered. The single trial attempt is consumed. The public demo cannot dial arbitrary customers.
- Development assistance is recorded in the AI log above. Runtime classification uses local examples and rules. Live Gemini inference remains unverified.

There is no upstream dispatch feed, automatic chat gateway or billing integration. The pre-dispatch workflow requires manual order entry and distribution of check links. Model configuration alone does not prove provider availability.
