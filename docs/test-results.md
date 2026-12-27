# Release verification · 27 December 2026

Build, 21 tests, local responsive Chrome checks and hosted Chrome checks passed. The hosted desk returned 2,000 rows after authentication and rejected unauthenticated access. A stale evaluator session returned 404. A fresh session produced a Hinglish scheduling proposal and an address proposal with a serviceable sandbox PIN.

The tenant endpoint recovered. Local confirmation wrote one sandbox reattempt for the morning of 28 December. Independent shipment read-back showed one scheduled event and a matching next attempt. The initial parser missed the receipt. The updated parser passed independent read-back and a regression test. No second booking was made.

Twilio accepted one hosted reminder, reported ringing and ended with no-answer. Audio playback remains unverified. Replay again matched 292/300. Earlier checkpoints below describe conditions at the time of each run.

## Earlier local evidence

Windows, Node 24.18. npm run build passed with Lucide module directive warnings. npm audit returned zero known findings. npm test passed 14 tests covering validation, stale proposals, transport retries, read-back, privacy filters, malformed model output, authorization, encrypted state, dispatch expiry and reissue.

npm run browser passed in Chrome at 1440, 1024 and 390 pixels. Login, case opening, takeover, customer message, resume, check creation, negative address response and persisted hold were exercised. The browser suite uses in-memory SQLite with synthetic records. No public or real-device test.

## Pilot transcript replay

npm run evaluate used the 300 v1.1 conversations, a fixed Monday clock, local classification, simulated TMS and PIN membership from the event pack. Examples were inspected during development. This is a regression score, not an independent prediction of real-world accuracy. Gold fields enter scoring only. No Gemini calls or external writes. Match checks include expected outcome, at most one write, slot and day, address fields and required PIN rejection.

| Group | Matched / total |
|---|---|
| All | 292 / 300 |
| English | 94 / 94 |
| Hindi | 68 / 69 |
| Hinglish | 81 / 88 |
| Tamil | 49 / 49 |
| Address update | 47 / 55 |
| Reattempt | 97 / 97 |
| Return | 26 / 26 |
| Prepaid | 31 / 31 |
| STOP | 15 / 15 |
| No response | 21 / 21 |
| Polite close | 20 / 20 |
| Redirect | 18 / 18 |
| No promise | 17 / 17 |

All eight misses used PINs absent from the event pack. Only the sandbox can establish actual serviceability. The report does not measure wording quality, real interventions or avoided failures.

The TMS documentation loaded but tenant creation repeatedly returned HTTP 500 INTERNAL. Verify schema, compare baseline and follow-up timeline, and test lost response with an authorized fresh sandbox tenant once available. key.txt was empty during testing. Provider tests used a stub. No live spend or cost-per-rescue estimate.


## Independent review — 26 December 2026 IST
- Re-ran the local build, 14 baseline automated tests, and browser regression. All passed. The local replay independently reproduced 292/300 (97.3%) after code changes; eight address cases failed with the dataset-only PIN proxy. This is not live AI or TMS evidence.
- Added opt-in HTTPS public-origin handling, secure desk cookies, strict cross-origin rejection, configuration validation and two regression tests. All 16 automated tests passed, and the post-change browser regression passed on desktop/tablet/mobile with login, takeover, preflight hold and reload. No public deployment was attempted.
- npm audit --omit=dev reported zero known vulnerabilities at review time, not a guarantee of security.
- The official TMS tenant endpoint returned HTTP 500 again on a single independent check; no live write could be proved. Local key.txt was still empty. A real LLM call, live HTTPS proxy and grader contract against a fresh tenant remain to verify; do not replace them with fake outcomes.

## Worker release
19 tests passed. Local Worker login, Hindi and Tamil address prompts and invalid PIN checks passed. Hosted HTTP checks covered login, the 2,000-row desk, rejection of invalid evaluator input, logout and session invalidation. A hosted Chrome check timed out at logout on its first run and passed on rerun. Trial voice tests use a simulated provider. Live calling and sandbox writes remain unverified.

## Public examiner demo
All 22 automated tests passed. Two consecutive hosted Chrome runs exercised Try Demo, manual demo password entry, separate browser sessions, case takeover and resume, customer answers, CSV inclusion and exclusion, analytics navigation, sign-out and link invalidation. The operator Chrome test passed separately. The local isolation test also checked session expiry, operator separation and rejection of voice requests. These checks used synthetic data and placed no calls.
