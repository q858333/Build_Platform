# Task 2 Final Review

## Final Verdict

- **Spec: PASS**
- **Quality: APPROVED**

The latest fixes resolve all previously reported Task 2 lifecycle, recovery-ordering, and child-timeout defects. No blocking findings remain.

## Narrow Re-review: History Revision and API Errors

- `historyRevision` starts at zero and is included by the single `snapshot()` producer, so `/api/status`, the initial SSE event, incremental log SSE events, and explicit state broadcasts all carry it.
- Close-time persistence invokes `onPersistSuccess` only after the queued `historyStore.finish()` fulfills. Only that callback increments `historyRevision` and calls `broadcastState()`.
- A rejected finish enters `onPersistError` without invoking the success callback, so it does not increment the revision. The history queue remains usable afterward.
- `broadcastState()` requests `snapshot({ includeLogs: false })`; the revision notification therefore does not resend or append logs.
- A late finish from an older run still increments the history revision because persisted history changed, while `broadcastState()` snapshots the current global state. The executable test confirms the notification observes the newer run and does not clear or resurrect the old one.
- Unexpected `GET /api/build-history` read rejection warns server-side and returns HTTP 500 with `{ ok: false, error: "读取构建历史失败", records: {} }`. The response contains no filesystem path or internal exception text.

## Verified Behavior

### History operations are serialized in FIFO order

- One `historyQueue` is created before server state initialization.
- Startup `recoverInterrupted()`, GET `read()`, build `start()`, and close-time `finish()` all enter that same queue.
- `createSerialTaskQueue()` chains each task from the prior tail and replaces a rejected tail with a fulfilled catch, so one failed history operation rejects its own caller but does not poison later work.
- This removes the prior stale recovery read-modify-write race while keeping `server.listen()` independent of recovery completion.
- The executable queue test pauses recovery, confirms later work does not start early, then verifies FIFO continuation through a rejected operation.

### Build admission and completion remain independent of finish persistence

- A build reserves the sole slot synchronously before its first `await`.
- Every pre-spawn return or throw releases exactly that reservation in `finally`.
- Child close clears only the matching token and publishes cleanup before scheduling history `finish()`.
- Pending or rejected finish persistence therefore does not retain the completed build slot, and a stale completion cannot clear a newer run.
- History start remains queued and awaited before spawn, preserving the required `running`-before-process ordering.

### Command timeout terminates children before resolving

- Timeout sends `SIGTERM`, schedules `SIGKILL` after the grace period, and does not resolve from either timer.
- The Promise resolves only from the child `close` event.
- The adversarial behavior test uses a child that ignores `SIGTERM`; it confirms `timedOut === true`, terminal signal `SIGKILL`, and `ESRCH` for the returned PID after resolution.
- `finish()` clears both the primary timeout and escalation timer. A separate process-level probe ran a normally exiting child with 5-second timeout/grace settings and the importing Node process exited in 0.15 seconds, confirming no live timer retained the event loop.

### Existing Task 2 contract remains intact

- Fixed `config/build-history.json` path and non-blocking recovery warning behavior.
- Safe `GET /api/build-history` response with empty-record degradation.
- Git lookup uses the selected project Git root, has a 3-second bound, and falls back to `"(unknown)"`.
- Correct Android/iOS `appTarget`, `environment`, and actual `projectTarget` mapping.
- History start occurs before build-script spawn.
- Start/finish failures are logged without changing the real build result.

## Findings

No HIGH, MEDIUM, or LOW findings.

## Verification

- `node --check server.mjs` — PASS.
- `node --test tests/build-history-server.test.mjs` — PASS, 13/13.
- `npm test` — PASS, 79/79.
- Normal-exit timer cleanup probe — PASS; process completed in 0.15 seconds despite 5-second timeout and kill-grace timers.

The Task 2 implementation is ready to proceed.
