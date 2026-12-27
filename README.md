# Relay · Dellivery operations

Synthetic pilot for the AccioJob NDR challenge. The desk can intervene before loading an order and recover a shipment after a failed attempt. [Open the hosted pilot](https://relay-ndr-rescue.aikanshkatiyar.workers.dev) · [Hosting and trial calls](docs/hosting.md).

https://github.com/user-attachments/assets/abbb68ff-6931-4f9c-b76d-641533d674e6

[Download the demo (MP4, 23 seconds)](https://raw.githubusercontent.com/Aikansh-Official/relay-ndr-rescue/main/docs/media/relay.mp4) · [English captions](docs/media/relay.srt)

Narration generated with [ElevenLabs](https://elevenlabs.io) using George. Music by [Sascha Ende](https://ende.app), *Happy Beats / Business Moves Vol. 1*, edited and mixed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## What Relay does

[Try the demo](#reviewer-walkthrough) · [Voice calls](#outbound-voice-calls-with-twilio) · [Test results](docs/test-results.md)

### Before dispatch

- **Customer readiness checks.** Enter an order, delivery date, time slot and payment type. Share a one-use link so the customer can confirm availability, address and cash readiness for cash-on-delivery orders.
- **Hold and recheck.** A negative answer flags what needs attention. An operator can agree on a fix and issue a new link, which invalidates the old one.
- **Ready-only dispatch CSV.** Export only orders with current, positive confirmations. Unanswered, expired, replaced and held orders stay off the list.

### After a failed delivery

| Feature | What happens |
| --- | --- |
| Priority queue | Review repeat attempts and failure reasons. Search by brand, city or shipment number suffix and filter by reason or case status. |
| Multilingual chat | Handle English, Hindi, Hinglish and Tamil. Hindi and Tamil replies use native scripts. The customer simulator lets reviewers try both sides of a conversation. |
| Rescheduling | Interpret requests such as “kal subah”, validate the date and slot, then ask the customer to confirm the proposed change. |
| Address correction and PIN serviceability | Check the proposed PIN against the transport management system (TMS) in sandbox mode. The public replay uses PINs in the pilot data as a proxy for coverage. |
| Payment changes and returns | Propose switching from cash on delivery to prepaid, or record a confirmed refusal for return to origin. Relay does not collect payment. |
| No-reply follow-up | Record one chat reminder after 30 minutes of silence and flag the case for an operator after another hour without a reply. |
| Human takeover and opt-out | Inspect shipment details and activity, take over a chat, reply manually and resume automation. A STOP request halts further automated replies. |
| Operations analytics | Filter by brand and date, compare failure reasons, review suggested prevention steps and track positive actions and median resolution time. These measures do not establish final delivery. |

### Outbound voice calls with Twilio

An operator can schedule a **voice reminder for an unanswered chat** in place of the chat reminder. After one minute, Relay checks that the case is still eligible and the Twilio trial is active. A reply, STOP, operator takeover or cancellation before dialing suppresses the call. Relay records the provider status and reserves the attempt before dialing to prevent duplicate calls.

The hosted trial rang one verified test phone and ended with `no-answer`. The single trial attempt is used. Audio playback was not verified. Calling is disabled in **Try Demo** and never uses phone numbers from the shipment feed. See [trial setup and safeguards](docs/hosting.md).

### Integrations and safeguards

- **Sandbox and examiner API.** The local operator desk can poll open failures. Examiners can start a conversation with their own sandbox key and shipment number, then send messages through the [two evaluator endpoints](ARCHITECTURE.md).
- **Booking verification.** Relay rejects stale confirmations, reuses the same operation ID on retries and checks the shipment timeline before marking a change verified. Unclear results stay pending.
- **Language processing.** A local classifier and rules handle the replay. An optional Gemini fallback can suggest intent within a daily request limit. Only the customer can confirm a proposed change.
- **Private workspaces.** The responsive desk runs on Cloudflare Workers with encrypted SQLite records. Demo sessions have separate case histories, customer links and exports. Signing out clears the demo workspace.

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
