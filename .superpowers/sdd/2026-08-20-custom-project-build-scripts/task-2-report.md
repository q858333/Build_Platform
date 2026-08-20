# Task 2 Report

## Status

Implemented the server-side save, safe client serialization, shell-file browsing, custom build selection, runtime path revalidation, environment construction, and custom `/bin/bash` execution contracts while preserving legacy system-script execution and the existing build lifecycle.

## RED evidence

- Command: `node --test tests/custom-build-server.test.mjs`
- Observed failure: `server.mjs` did not export `createBuildSpawnSpec`; Node exited 1 before any implementation was added.
- This was the expected missing-capability failure for the new server contract.

## GREEN evidence

- Command: `node --test tests/custom-build-server.test.mjs tests/build-history-server.test.mjs`
- Result after implementation: 20 tests passed, 0 failed, exit 0.
- Command: `npm test`
- Result after implementation: 98 tests passed, 0 failed, exit 0.

## Exact files

- Modified `server.mjs`
- Modified `tests/build-history-server.test.mjs` only for the new spawn invocation assertion
- Created `tests/custom-build-server.test.mjs`
- Created `.superpowers/sdd/2026-08-20-custom-project-build-scripts/task-2-report.md`

## Verification

- `node --check server.mjs`: exit 0
- `node --test tests/custom-build-server.test.mjs tests/build-history-server.test.mjs`: 20 passed, 0 failed
- `npm test`: 98 passed, 0 failed

## Self-review

- Task 1 helpers are imported and used for normalization, text parsing, path validation, selection, environment creation, and public summaries; validation logic was not duplicated.
- Project-list serialization removes `buildScripts` and `buildEnv` before adding only `buildConfigSummary`; internal project lookup still uses complete records.
- Custom paths are validated when saved and again while constructing the spawn specification, before Git/history/spawn work. The existing `finally` releases reservations when preflight does not spawn.
- Custom execution is `/bin/bash` plus a one-element argument array and project cwd. Legacy execution remains the system script directly with empty arguments and server cwd.
- Environment merge order is process environment followed by `createBuildEnvironment`, so validated custom values override ordinary process keys while system contract values win over both.
- Existing child output, QR parsing, nonzero completion, history queue/revision, Git timeout, run-token safety, and terminal logging paths remain in place.
- No custom variable value or Pgyer key is serialized or logged by the new code.

## Concerns

- None known. HTTP route behavior is assembled from directly tested exported helpers; the full regression suite remains green.

## Fix round 1

### RED evidence

- Added streaming-redaction and real child-process tests first.
- `node --test tests/custom-build-server.test.mjs` failed at module instantiation because `server.mjs` did not yet export `createStreamingRedactor` (exit 1), confirming the missing security behavior before implementation.

### Changes

- Added a reusable stateful streaming redactor that withholds an unsafe suffix, handles secrets split across chunks, and replaces non-empty literal values with `[REDACTED]` without regex interpretation.
- Added shared child wiring that redacts stdout, stderr, and child error text, flushing held tails on error/close.
- Changed build output/QR parsing and logging to consume only redacted stdout; custom builds protect all `project.buildEnv` values plus Pgyer key, and system builds protect the Pgyer key.
- Added real child-process tests for split stdout/stderr, Unicode/regex/overlapping values, runtime deletion with coordinator release/re-reserve, custom nonzero completion through `finishBuildRun`, and legacy direct system execution.

### GREEN evidence

- `node --test tests/custom-build-server.test.mjs tests/build-history-server.test.mjs`: 25 passed, 0 failed.
- `node --check server.mjs`: exit 0.
- `npm test`: 103 passed, 0 failed.
- Actual `/bin/bash` children were spawned by the tests; every published fragment was checked against both custom and Pgyer secret values.

### Fix-round self-review

- Empty values are excluded so they cannot cause universal replacement.
- Secrets are deduplicated and matched longest-first, covering overlapping values deterministically.
- Literal prefix matching makes regex metacharacters safe; buffering by the longest secret prevents premature cross-chunk publication.
- Child error callbacks receive a fixed safe error while the detailed message follows the redacted stderr path.
- No raw child output reaches `appendLog` or the QR/download tail.

## Fix round 2

### RED evidence

- Added the unified output-boundary test before implementation.
- `node --test tests/custom-build-server.test.mjs` failed because `server.mjs` did not export `createSensitiveOutputBoundary` (exit 1), proving the production-wide boundary was absent.

### Changes

- Added a tokenized active-sensitive-value boundary and activate it immediately after project selection using every non-empty `project.buildEnv` value plus `PGYER_API_KEY`.
- Routed every `appendLog` type through literal discrete redaction, while retaining the streaming redactor for cross-chunk child output. Existing `[REDACTED]` markers are preserved, making double redaction stable.
- Sanitized snapshot/status/SSE display strings recursively, including command, target command/label, Pgyer URLs, and log text.
- Redacted selected-project preflight error responses and held active values until the final history broadcast/error log. Generation tokens prevent an older async completion from clearing a newer build's active secret set.
- Added boundary coverage where custom values equal or occur inside script path, project path/name, error text, command, Pgyer URLs, and log/SSE payloads; also covered secret-set replacement and stale clear tokens.

### Identity-field decision

- `projectId`, `projectTarget`, and `appTarget` remain unchanged in snapshot structures even if textually equal to a configured value. They are routing/state identity fields required by the client, not display/log strings; redacting them would break build-state restoration and navigation. All display occurrences of the same value are still redacted.

### Verification

- `node --check server.mjs`: exit 0.
- `node --test tests/custom-build-server.test.mjs tests/build-history-server.test.mjs`: 26 passed, 0 failed.
- `npm test`: 104 passed, 0 failed.

### Concerns

- None known.
