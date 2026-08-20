# Task 2: 服务端构建生命周期与历史接口

Read the complete design and implementation plan before editing.

## Files

- Modify `server.mjs`
- Create `tests/build-history-server.test.mjs`

## Contract

- Consume `createBuildHistoryStore` and `buildHistoryKey` from `lib/build-history.mjs`.
- Use exactly `config/build-history.json`.
- On service startup call `recoverInterrupted()`; failure warns but never prevents startup.
- Add `GET /api/build-history` returning `{ ok: true, records }`; read failures return a safe response and warn without exposing paths.
- After all build request validation and before spawning, resolve current Git branch with `git branch --show-current`, falling back to `(unknown)`.
- Start history with `{ projectId, appTarget, platform, projectTarget, environment, gitBranch }`.
- `appTarget` is Android `androidApp` or iOS `iosApp`; `environment` is the selected test/production variant; `projectTarget` is the actual Android module/variant target or iOS scheme used by the build.
- History start errors must be logged/appended to the existing build log and must not prevent spawn.
- In child close, finish the same key with `success` iff exit code is zero, else `failed`. Finish errors must be logged and must not change existing final logs or cleanup semantics.
- Preserve all existing routes, SSE behavior, Git pull/branch behavior, build guards, log output, and Pgyer behavior.

## TDD

Write failing contract tests first and record RED evidence. Cover imports/path, recovery, route, start-before-spawn, finish-on-close, Android/iOS mappings, branch fallback, and non-blocking history errors. Prefer behavioral tests where practical; static contract checks may supplement process-heavy behavior.

Run:

```bash
node --check server.mjs
node --test tests/build-history-server.test.mjs
npm test
```

## Constraints

- Modify only the two listed implementation/test files plus the task report.
- No packages, Git commits, subagents, or unrelated cleanup.

## Report

Write `.superpowers/sdd/2026-08-20-project-list-build-history/task-2-report.md` with RED/GREEN evidence, files, verification, self-review, concerns. Return only status, test summary, concerns.
