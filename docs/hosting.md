# Cloudflare deployment

[Open Relay](https://relay-ndr-rescue.aikanshkatiyar.workers.dev). Reviewers use Try Demo or the public password `relay-demo`. Reserve DESK_PASSWORD for the operator. Never put secrets or raw pilot records in Git.

## Build and verify

With the v1.1 pack extracted as described in README, run npm ci, npm run pack, npm run build and npm test. The pack script generates worker/pilot.json with masked references, city, brand, language, failure type, attempt and time, plus a PIN lookup set. Only the Worker bundle uses this file.

For a new instance create an ignored .dev.vars with DESK_PASSWORD and STORAGE_KEY (32 random bytes as 64 hex characters). Keep the storage key stable. Run npx wrangler dev --local --port 8792. Test with node --env-file=.dev.vars scripts/verify.js http://127.0.0.1:8792 --journey. This last option creates two replay cases.

Deploy with an authenticated Wrangler account using npx wrangler deploy --secrets-file .private/worker-secrets.json. This ignored JSON object carries the same two secret names. Subsequent code deploys preserve existing secrets. Optional GEMINI_API_KEY must be set separately on a non-billed project. Never pass secrets as URL parameters. Test the existing hosted instance with node --env-file=.env scripts/hosted-browser.js using the matching desk password.

## Runtime

Static assets are served by Workers. One SQLite Durable Object runs Express for the pilot. Its storage adapter shares SQL and authenticated encryption with the local app. Operator sessions and short-lived evaluator credentials survive idle eviction. Cron checks timers and deletes expired session records every five minutes. The hosted desk replays the synthetic pack. Evaluator endpoints use their own supplied sandbox credentials. In-memory throttles reset on eviction. Production use requires additional edge limits, retention rules and a verified live timeline schema.

## Optional outbound test

Only configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM and TWILIO_TEST_TO as private secrets after verifying a consenting trial destination and remaining allowance. Never use a number from the feed. A signed-in operator can schedule one call instead of a chat reminder. The next scheduler pass after one minute checks whether the case is still unanswered and the account remains an active trial. Reply, STOP, claim or cancellation suppress a scheduled call. A call already sent to the carrier cannot be recalled. A deployment-wide reservation blocks repeat attempts even after timeouts. A recorded provider status is separate from a confirmed delivery. A Durable Object alarm handles the one-minute deadline and status checks, with cron as a fallback. The hosted trial rang once and ended no-answer on 27 December 2026. The reservation remains consumed.
