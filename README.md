# Dellivery NDR Rescue

Local milestone A prototype for rescheduling failed deliveries through chat. Node 24.18, Express, JavaScript and built-in SQLite. No build step or login. No public deployment yet.

Run npm ci, npm test, then npm start. Check http://127.0.0.1:3000/health. Copy .env.example to .env and set ENABLE_EVAL_HOOKS=true only for sandbox testing. Hooks can write to the organizer sandbox with the supplied key. Never use production credentials.

[Architecture and file map](ARCHITECTURE.md) · [Discovery](docs/discovery.md) · [Checklist](docs/requirements.md) · [Tests](docs/test-results.md) · [AI assistance](docs/ai-usage.md)

Only scheduling for unreachable and future-delivery cases is wired. The sandbox response mapping remains provisional. STOP suppresses local replies only. Other actions, reminders, ingestion, operator login, React/Vite views and deployment remain open.
