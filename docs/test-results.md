# Local evidence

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
