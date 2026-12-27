# AI assistance

Codex reviewed the brief and pilot records, drafted product and engineering decisions, implemented the local pilot, ran tests and refined parsing after inspecting evaluation examples. Aikansh owns review, independent testing, explanation and submission. No submission or deployment occurred.

The app uses local character-trigram classification and rules, with optional structured Gemini suggestions for unresolved messages. Model input is restricted to selected vocabulary. Addresses, credentials, contact details and shipment IDs remain outside provider calls. Provider calls were simulated for testing because the local key file was empty.

Independent Red review added opt-in HTTPS origin configuration and a focused regression test; the candidate must review and understand the patch. No new external deployment or submission was made.

Codex adapted the pilot for Workers, separated dispatch checks, added trial voice integration and deployed the site with operator authorization. No competition submission. Voice provider tests used test doubles.

Codex updated Worker transport handling, sandbox receipt checks, trial scheduling and release documentation. With operator approval, it tested one synthetic reattempt and one trial call. The call rang unanswered.

Codex implemented the public replay login, session isolation and browser regression checks. The replay uses the local classifier only.
