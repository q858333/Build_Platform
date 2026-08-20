# Task 2 Report

## Status

Complete after independent-review fixes. `server.mjs` now provides atomic build admission, non-blocking close persistence and startup recovery, bounded Git branch lookup, the safe history endpoint, and lifecycle recording.

## RED evidence

- Command: `node --test tests/build-history-server.test.mjs`
- Result: exit 1; 5 tests, 0 passed, 5 failed.
- Expected cause: `server.mjs` had no build-history import/store, recovery, route, start call, finish call, mapping, or branch fallback.
- Review-fix RED: importing the new behavioral tests failed because `createBuildCoordinator`, `finishBuildRun`, and timeout-capable `runCommand` did not exist. This reproduced the missing atomic slot, non-blocking completion, and finite timeout contracts before implementation.
- Queue/termination RED: importing the next behavioral tests failed because `createSerialTaskQueue` did not exist; the prior timeout implementation also resolved before child close and had no SIGKILL escalation contract.
- Task 3 integration RED: 3 new contracts failed as expected—successful finish did not publish a post-persistence notification, snapshots lacked `historyRevision`, and history read failures incorrectly returned `ok: true`.

## GREEN evidence

- Command: `node --check server.mjs && node --test tests/build-history-server.test.mjs`
- Result: exit 0; syntax valid; 13 tests passed, 0 failed.
- Command: `npm test`
- Result: exit 0; 78 tests passed, 0 failed.

## Files

- Modified `server.mjs`.
- Created `tests/build-history-server.test.mjs`.
- Created this report.

## Verification and self-review

- Store path is exactly `config/build-history.json`.
- Startup fires interrupted-build recovery with rejection handling but does not await it before listening.
- Recovery, endpoint reads, build starts, and build finishes all use one FIFO `historyQueue`; its internal tail absorbs rejection solely for queue continuity while each caller still receives its own rejection. This prevents recovery/old-finish/new-start read-modify-write overlap and gives GET a consistent ordered snapshot.
- `GET /api/build-history` returns only `{ ok: true, records }`; unexpected read errors warn and return empty records.
- A request synchronously reserves the sole build slot before its first `await`; a `finally` releases that exact token for every validation, read, command, history-start, or spawn failure before a child starts.
- Coordinator behavior tests prove a second concurrent reservation is rejected and a failed preflight reservation can be retried.
- Branch lookup uses the selected project's Git root/path with a finite 3-second timeout and falls back to `(unknown)` for timeout, command failure, detached/empty output, or other unsuccessful results.
- Timed commands send SIGTERM, wait a bounded grace period, escalate to SIGKILL, and resolve only from the child's `close` event. Tests use a real child that ignores SIGTERM and verify its PID no longer exists when the Promise resolves.
- Android/iOS `appTarget`, `environment`, and actual `projectTarget` mappings match the brief.
- History starts before spawn and finishes on close using success only for exit code zero.
- Close synchronously clears only the matching run token, increments `stateRevision`, and emits the ending meta log before scheduling best-effort history finish. A deliberately pending persistence test proves a new run can begin immediately, and stale completion cannot clear it.
- Snapshots, `/api/status`, and SSE now carry `historyRevision`, initially `0`. Only a successfully resolved queued `finish` increments it and sends a log-free `broadcastState()` snapshot; rejected finishes do neither. A late old finish broadcasts the actual current run rather than restoring stale runtime identity.
- Unexpected history read/queue failures now return HTTP 500 with `{ ok: false, error: "读取构建历史失败", records: {} }`; the response contains no filesystem path.
- Start/finish errors append error logs and preserve spawn and real build result logging.
- Mutation review: executable tests fail for non-atomic reservation, failure to release, persistence-before-cleanup, stale-run clearing, premature revision broadcast, revision-on-rejection, unordered history work, a queue poisoned by rejection, absent command timeout, premature timeout resolution, or missing SIGKILL escalation. Static supplemental checks cover exact path/import, safe error response, revision wiring, route, mappings, Git cwd/fallback, and history arguments.
- Only the three permitted files were changed; no package or Git operations were performed.

## Concerns

- The endpoint and full HTTP build path still use supplemental static contract checks; concurrency coordination, stale-close protection, pending persistence, serialized/rejection-safe history work, and real process termination now have executable coverage against exported production helpers.
