# B02 Gmail amendment — 23 October 2026

Owner requested Gmail verification after registration and selected a sender. Inspected AGENTS.md, PRD DOCX, existing authentication token/outbox service, worker/config/CLI, unit tests, API documentation and Git state before edits. Work remains on feature/B02-backend-development-authentication. B02 acceptance is still pending; no merge/deployment/B03 work.

Implemented Gmail SMTP adapter (Nodemailer 10.2.1, definitions 8.0.2 pinned), configuration validation, plain-text verification/reset messages, TLS and bounded socket timeouts, stable job-based Message-ID, provider rejection propagation, continuous `email:work`, SMTP-auth-only `test:provider`, and safe configuration/error output. Existing encrypted outbox, retries, dead state and lease fencing remain in use. No schema migration, token semantics, HTTP contracts or Postman collection change was necessary. Setup/live Postman instructions are in ../gmail.md; .env.example contains placeholders. Private .env uses the owner-selected sender with an App Password placeholder; no secret printed or committed.

Changed files: src/email/{config,cli,gmail,check}.ts, test/unit/email.test.ts, package.json/lock, .env.example, README, docs/api/B02.md, provider compatibility script, Gmail decision/setup/report, tracker/AGENTS and this evidence. API and Postman exports retain their deterministic synthetic fixture flow.

Actual checks (evidence/B02/2026-10-23-gmail/):

- `npm run build`: exit 0 (build.txt).
- `npm run typecheck`: exit 0 (typecheck.txt).
- `npm run lint`: exit 0 (lint.txt).
- `npm test`: 16 unit and 7 API passed; integration initially failed two before-all hooks because 3307 was offline (tests.txt). The sandbox first blocked the TS runner with spawn EPERM; rerun with approved escalation reached these results.
- `powershell -NoProfile -File scripts/local-mysql.ps1 start`: exit 0, started existing separate MySQL test instance.
- `npm run test:integration`: exit 0, 23 real MySQL tests passed (integration.txt). Final aggregate: 46 passed, no pending. New tests cover config/production guard, SMTP TLS/options, message contents, mocked SMTP recipient/From/Message-ID and failure propagation. Existing MySQL tests cover outbox rollback, retries, leases and payload cleanup.
- `node dist/email/check.js`: exit 1, blocked by placeholder App Password (provider.txt). The initial `npm run test:provider` attempt was sandbox-blocked by spawn EPERM; the compiled equivalent established the configuration gate without network delivery.
- Dependency installation reported 0 vulnerabilities. No live SMTP message sent, no manual Postman clicks, and no new Newman execution claimed.

Recovery: no migration or rollback DDL. Stop the worker before changing transport; restore reviewed code/config if necessary. Keep EMAIL_JOB_KEY unchanged for queued payloads. SMTP delivery is at least once; uncertain success/crash can duplicate. Stable Message-ID is not an idempotency guarantee. Starting the worker attempts all due jobs, including historical jobs; expired/superseded tokens require a fresh verification request. Runtime still requires a working database account; the previously reported MariaDB 1045 issue has not been changed by this amendment.

Open gates: private Google App Password, successful SMTP auth, actual inbox receipt and token consumption, Gmail account/capacity review and production session integration. Exact live Postman bodies and commands: ../gmail.md. Gmail app-password eligibility is governed by Google. No fake fallback occurs when Gmail fails. Automated tests remain isolated and never send real mail.

Next milestone remains gated by explicit B02 acceptance; the complete existing B03-next-prompt.md is unchanged and must not be executed yet.
