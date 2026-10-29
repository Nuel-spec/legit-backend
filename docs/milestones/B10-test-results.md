# B10 executed results — 29 October 2026

Status ACCEPTED as of 29 October 2026.

29 October 2026: owner reported completion of all 44 B10 manual Postman requests, explicitly stated "i accept B10", and authorised pushing to GitHub. B10 is ACCEPTED. Completion is owner-reported, not an independently captured full GUI assertion report; existing automated evidence is unchanged. Inherited provider/public webhook/Gmail/production gates remain. No merge, deployment or B11 implementation authorised.

Original executed verification below is unchanged. Synthetic local evidence only. No provider/production/remote CI/manual GUI acceptance inferred.

| Executed command/check | Actual result | evidence/B10/ |
| --- | --- | --- |
| npm run typecheck (baseline) | exit 0 | baseline-typecheck.txt |
| npm run lint (final) | exit 0 | lint.txt |
| npm run typecheck (final) | exit 0 | typecheck.txt |
| npm run build (final) | exit 0 | build.txt |
| npm test (final) | exit 0; 56 unit + 7 API + 185 MySQL = 248 passing, zero failed/pending | npm-test-final.txt |
| npx mocha --import=tsx --timeout 40000 test/unit/merchandising.test.ts test/integration/merchandising.test.ts (intermediate) | exit 0; 17 passing before the final two integration cases were added | targeted-tests.txt |
| node scripts/generate-contracts.mjs | exit 0; maintained artifacts generated | API/OpenAPI/Postman files |
| node scripts/verify-b10-postman.mjs | exit 0; 44 requests / 75 assertions; zero failures; 1 prerequest | postman.txt/json |
| node --check scripts/generate-merchandising-contracts.mjs | exit 0 | terminal |
| node --check scripts/verify-b10-postman.mjs | exit 0 | terminal |
| node .local/b10-local-migration.mjs | exit 0; private backup, 012 migration and runtime readiness passed | migrate-mariadb.txt, mariadb-runtime.json |
| npm run seed:b10:local | exit 0; additive synthetic fixture creation, no retained-data reset | mariadb-fixtures.txt |
| node scripts/check-b10-artifacts.mjs | exit 0; 44 requests, 5 setup/39 new; zero populated runtime variables/broken references/private leaks; prior SQL unchanged | artifact-check.json |
| git diff --check | exit 0; line-ending notices only | terminal |

Full test command in PowerShell:

```powershell
npm test 2>&1 | Tee-Object -FilePath docs/milestones/evidence/B10/npm-test-final.txt
exit $LASTEXITCODE
```

Newman command:

```powershell
$env:NEWMAN_MODULE_PATH=Join-Path (Get-Location) '.local/postman-tools/node_modules/newman/index.js'
node scripts/verify-b10-postman.mjs 2>&1 | Tee-Object -FilePath docs/milestones/evidence/B10/postman.txt
```

That runner uses a compiled app and explicit fake provider on an ephemeral loopback port, seeds only guarded disposable MySQL and exports assertion/status summaries, not runtime tokens. The independently installed Newman dependency emitted an fs.F_OK deprecation warning under Node 24; exit status/assertions passed. No package versions were changed to suppress the warning.

Final MySQL coverage includes fourteen new B10 cases plus all 171 inherited cases. It verifies duplicate-create/edit races, session/role rechecks, ownership/guest/unpaid/undelivered/full-refund denial, negative-rating publication, pending/edit/rejected visibility, partial refund eligibility, banner schedules/visibility/versioning and roles, content rollback on audit failure, service reconstruction and additive migrations, exact capture/refund/commission totals, settled transfers and provider reversals, current source positions and recovery posting reconciliation, report/CSV role isolation, provider segregation, UTC boundaries, pagination/whole-range totals and rejection of 5,001-row exports. Five new unit cases cover Unicode/control-aware CSV formulas, escaping, strict content bounds, schedules/moderation reasons and UTC range validation.

Earlier failures are diagnostics, not final passes:

- First fixture attempts lacked seeded delivery options, then encountered existing fixed catalogue product IDs; the corrected fixture setup reuses the established catalogue-before-basket sequence.
- Trigger-based audit failure injection was denied by existing MySQL privileges; switched to a service persistence fault without granting privileges or changing server settings.
- Partial fault refund included proportional outbound delivery; corrected expected total from 2,500,000 to 2,750,000 minor units.
- npm-test-initial-failure.txt: new tables dropped without clearing 012 metadata by the old auth harness; corrected that disposable reset. The failed run left open pools and was stopped after failure reporting; not counted as passing.
- npm-test-fixture-collision.txt: inherited B09 integration finance email conflicted with manual fixture identity. B10 fixture helper resolves only the known harness row inside the guarded disposable schema. Retained-development users are not renamed.
- Sandbox blocked TypeScript compiler helper/Git child processes; reran the affected commands with approved escalation. No bypass or new grants.

The initial draft 012 metadata was cleared once in guarded disposable MySQL while the unapplied-to-retained-data schema was still being developed. Final 012 was then applied normally to retained MariaDB after private backup. Applied 001-011 statements/checksums stayed unchanged throughout. Private backup SQL/configuration files remain ignored and uncommitted.

No new B10 provider integration exists; no provider acceptance command was run for B10 and no real Paystack call was made. Historical provider skips/public webhook/Gmail/production gates remain exactly that. No socket suite is required: B11/socket functionality was not implemented. Owner reported completion of all 44 manual requests and explicitly accepted B10 on 29 October 2026; this does not add independently captured GUI/provider evidence.
