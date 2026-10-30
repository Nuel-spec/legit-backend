# Harden pilot request admission and prepare backend release handover

The accepted B11 pool rejected requests when its five connections were busy. B12 bounds waiting at 100 requests and returns a safe retryable 503 on overflow. The exact-size local workload now completes 500 reads and ten quote/order flows with read p95 below one second. Private binding, explicit loopback proxy trust, remote-production MySQL CA enforcement, realtime drain/error visibility and operator aggregate monitoring support controlled release preparation.

Adds reproducible synthetic backup/restore, capacity, full Postman smoke and worker recovery tooling; twelve operational Postman requests; provider-neutral Nginx/systemd templates; and security/operations/recovery/handover documentation. No migration, commercial-policy change, live deployment or money movement is included. Applied schema 001–013 remains unchanged.

Validation: lint/typecheck/build, 278 automated tests, 281 Postman requests/632 assertions, 34 worker-process checks and a 68-table restore passed; exact commands/results are in B12-test-results.md. Local fake verification does not satisfy Paystack/public webhook/Gmail or marketing sender approval. Hosting/domain selection, selected-host TLS/proxy/supervision/backup/capacity verification and explicit owner release authority remain gates. Single realtime-process and financial-mutex pilot limitations remain.

Owner accepted B12 on 30 October 2026 after reporting completion of all 12 manual Postman requests and authorised the feature-branch push. Manual completion is owner-reported; automated evidence is unchanged. Merge and deployment remain unauthorised.
