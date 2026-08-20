# Task 1: 构建历史存储模块

Read `docs/superpowers/specs/2026-08-20-project-list-build-history-design.md` sections “历史记录模型” and “持久化”.

## Files

- Create `lib/build-history.mjs`
- Create `tests/build-history.test.mjs`

## Required API

- `buildHistoryKey(projectId, appTarget): string`
- `createBuildHistoryStore(filePath, options?): { read, start, finish, recoverInterrupted }`
- options: `now(): Date`, `warn(message)` with production-safe defaults.

## Required behavior

- Document `{ version: 1, records: { [key]: record } }`.
- Valid statuses only `running|success|failed`.
- `start(input)` writes running with startedAt and returns record.
- `finish(key,{status})` only accepts success/failed, keeps startedAt, writes finishedAt, computes non-negative durationMs.
- Separate appTargets never overwrite one another.
- File missing = empty document.
- Bad JSON/shape/record = safe empty/filtered result and warn; no throw that stops callers.
- Atomic same-directory unique temp write, mode 0600, rename, cleanup own temp file on failure.
- `recoverInterrupted()` converts all running records to failed with now finishedAt and elapsed duration.

## TDD

Use `mkdtemp` and injected deterministic time. Write tests first and observe missing module failure. Cover key, start, success, failure, duration, isolation, restart read, missing file, corrupt JSON, invalid shape/status/time, temp cleanup/permissions, interrupted recovery. Run targeted and `npm test`.

## Constraints

- Modify only the two listed files plus report.
- No external package, subagent or Git commit.

## Report

Write `.superpowers/sdd/2026-08-20-project-list-build-history/task-1-report.md` with red/green evidence, files, self-review, concerns. Return only status, test summary, concerns.
