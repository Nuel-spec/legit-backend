# Gmail verification and password reset mail

Owner requested Gmail SMTP on 23 October 2026. Registration already creates an encrypted email job in the same database transaction as the account. The separate worker sends it after commit; HTTP 201 means queued, not delivered. No schema migration or API change is required.

## Account setup

1. Sign in to the sending Google account and enable 2-Step Verification: https://myaccount.google.com/security.
2. Open https://myaccount.google.com/apppasswords and create an App Password for Legit Hair. Some managed/Advanced Protection accounts do not offer this option; see Google's account eligibility instructions below. Use an App Password, not the normal account password.
3. Set these values privately in `.env`:

```dotenv
EMAIL_TRANSPORT=gmail
GMAIL_USER=your-sender@gmail.com
GMAIL_APP_PASSWORD=your-16-character-app-password
EMAIL_JOB_KEY=your-existing-stable-64-hex-key
```

Keep the existing EMAIL_JOB_KEY: changing it prevents decrypting existing queued mail. Never commit credentials. Spaced Google App Passwords are normalized. Sender is the authenticated account; no arbitrary From override is exposed.

## Run and test

1. `npm run test:provider` checks Gmail TLS/authentication without sending mail. It does not prove inbox delivery.
2. `npm run dev` starts the normal application on port 4000. `/ready` must return 200. Resolve database account error 1045 before proceeding.
3. In a second terminal run `npm run email:work`. Leave it running to process new and retried jobs automatically. `npm run email:drain` instead attempts up to 100 currently due jobs once.
4. In Postman POST `http://localhost:4000/api/v1/auth/register`, Content-Type application/json:

```json
{"email":"your-recipient@example.com","name":"Test Customer","password":"Synthetic password 123!"}
```

Use a real inbox you control, and a fresh registration email. Expected: 201. Check the recipient's inbox/spam for the verification token.
5. POST `http://localhost:4000/api/v1/auth/verify-email`:

```json
{"token":"paste-token-from-email"}
```

Expected: 204. Reusing it returns 400 INVALID_TOKEN. This is a token for the existing POST API, not a clickable GET link; a frontend verification page is not implemented.
6. POST `/api/v1/auth/login` with the same email/password. Expected: 200. Before verification, login returns 403 EMAIL_UNVERIFIED.
7. POST `/api/v1/auth/password/forgot` with `{"email":"your-recipient@example.com"}`; use the reset token received by email in POST `/api/v1/auth/password/reset` with `{"token":"received-token","password":"Changed synthetic password 456!"}`. Expected: 204.

Failed jobs retry after 30, 60, 120 and 240 seconds, then become dead after five attempts. Inspect only `id,status,attempts,last_error,available_at` in `email_jobs` for diagnosis; payloads contain encrypted credentials. Logs do not print recipients, tokens, App Passwords or raw SMTP errors. Correct settings and request a new verification email if a job is dead. Resending supersedes previous tokens.

Pending fake-mode jobs use the same outbox. Starting Gmail delivery attempts all due jobs, including old jobs; request a fresh token if an older one has expired/been superseded. Gmail is at-least-once delivery: SMTP success followed by a process crash can cause a duplicate. A stable Message-ID aids correlation, not provider deduplication. Fake transport remains available only for deterministic tests/development and is never a fallback after Gmail failure.

The disposable Postman fixture server on port 4002 is for deterministic tests, not live mail. Do not drain its synthetic-key jobs using the normal development worker.

## Sources and acceptance

- Google App Password requirements: https://support.google.com/accounts/answer/185833
- Nodemailer SMTP/TLS configuration: https://nodemailer.com/smtp
- Nodemailer Gmail guidance: https://nodemailer.com/usage/using-gmail

Gmail credentials, authenticated SMTP check, actual receipt, token consumption and production sender/capacity review must be verified separately. Automated mocked delivery is not live provider acceptance. No live mail is sent by the automated test suite.
