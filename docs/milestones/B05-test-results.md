# B05 foundation executed results — 26 October 2026

Partial-scope evidence only. B05 is IN_PROGRESS. Required business-policy answers are pending; no basket-item, merge, delivery quote, expiry or USD-conversion acceptance claim is made.

| Exact command/check | Actual result | evidence/B05/ |
| --- | --- | --- |
| npm run lint | exit 0 | lint-foundation.txt |
| npm run typecheck | exit 0 | typecheck-foundation.txt |
| npm run build | exit 0 | build-foundation.txt |
| npm test (sandbox attempt) | runner blocked by esbuild spawn EPERM; tests did not execute | npm-test-foundation.txt |
| npm test (approved execution) | exit 0; 26 unit + 7 API + 64 real MySQL = 97 passing, 0 failed/pending | npm-test-foundation-approved.txt |
| node scripts/generate-contracts.mjs | exit 0; maintained contracts generated | generated files |
| npm run lint (including new contract/runner scripts) | exit 0 | lint-contracts.txt |
| node scripts/verify-b05-postman.mjs | 15 requests, 40 assertions, 0 failures; PowerShell wrapper initially returned 1 due to pre-existing Newman stderr deprecation | postman-foundation.txt |
| node scripts/verify-b05-postman.mjs, output redirected; explicit LASTEXITCODE captured | Node exit 0; 15 requests, 40 assertions, 0 failures | postman-foundation-final.txt; postman.json |
| Node artifact validation and git diff --check | 15 runtime token/basket exports empty, OpenAPI references resolve, redacted Newman metrics agree; diff check exit 0 | artifact-check.json; terminal |

Commands ran from C:\xampp\htdocs\legit-backend-development. Initial outputs used `2>&1 | Tee-Object <report path>`. Final Newman execution used:

```powershell
$env:NEWMAN_MODULE_PATH = Join-Path (Get-Location) '.local/postman-tools/node_modules/newman/index.js'
node scripts/verify-b05-postman.mjs *> docs/milestones/evidence/B05/postman-foundation-final.txt
$b05RunnerExit = $LASTEXITCODE
Write-Output "Newman node process exit: $b05RunnerExit"
exit $b05RunnerExit
```

Database: separate real MySQL 8.4 on guarded legit_hair_b01_test with TEST_DB_* and no application-credential fallback; `powershell -NoProfile -File scripts/local-mysql.ps1 status` confirmed port 3307 before execution. Database suites and Newman ran sequentially. Tests applied migration 005; no manual SQL changed production or the XAMPP development database.

New unit tests cover exact item multiplication/addition, overflow including intermediate multiplication, and negative/fractional/nonfinite values. Nine new integration cases cover hash-only credential persistence and response/log secrecy; guest isolation and nondisclosing errors; simultaneous first customer creation; customer/guest ownership isolation; ambiguous/malformed credentials without anonymous fallback; owner injection/staff denial; revoked sessions; additive migration recovery retaining guest access; and persistent anonymous creation rate limits without excess baskets. Existing 85 tests pass. Foundation Postman covers positive/negative HTTP behavior with synthetic users; only redacted status/assertion metrics are saved.

No manual GUI, delivery policy acceptance, load/backup restore, local MariaDB B05 migration, production deployment, provider or remote CI result is claimed. Full milestone verification and closeout remain outstanding.

The initial overly broad runtime-variable scan also matched four pre-existing synthetic account verification/reset fixture tokens. The corrected scan excludes those documented deterministic fixtures and verifies actual runtime tokens/basket IDs; their values were not printed. No application changes followed the successful regression run; subsequent changes are contract/scripts/documentation with lint and actual Newman execution above.
