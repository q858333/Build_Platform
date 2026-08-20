# Task 4: 构建中导航保护与新增工程闭环

Read first: `docs/superpowers/specs/2026-08-19-project-home-routing-design.md` sections “项目打包页” and “错误处理”. Tasks 1–3 are complete; do not redesign routing.

## Files

- Modify `public/app.js`
- Modify `tests/ui-contract.test.mjs`

## Required state and functions

- Add `let buildRunning = false`.
- Implement `guardProjectNavigation(targetHash): boolean`.
- Continue using existing `currentProjectHash` as the active detail Hash.

## Build-running navigation guard

- At the beginning of `render(snapshot)`, synchronize `buildRunning = Boolean(snapshot.running)` and `backToProjectsButton.disabled = buildRunning`.
- `guardProjectNavigation(targetHash)` returns true when not building or when target equals `currentProjectHash`.
- When building and target differs, it returns false, restores `location.hash` to `currentProjectHash`, and writes `构建进行中，无法切换项目` through the existing local log/status mechanism. Do not use alert/confirm.
- `navigateToProjects()` calls the guard before setting `#/projects`.
- `renderRoute()`/`hashchange` calls the guard before parsing a changed Hash. The restore must not cause an infinite hashchange loop: the restored current Hash is allowed.
- Direct card routing remains unchanged; normally cards are only visible on home.

## New-project flow

- `addProjectButton` remains only on project home (already true in HTML).
- After `/api/projects/save` succeeds: close dialog, set/navigate to `#/projects`, call `loadProjects()` to rebuild `projects` and `buildApps`, remain on home, then log `已新增工程：...`.
- Remove obsolete post-save platform/tab/panel selection and the obsolete preferred-project argument to `loadProjects`.
- On save failure keep dialog open and retain existing error logging.

## Compatibility

- Existing build request, EventSource, Git, logs and route activation remain.
- A build start immediately calls `render({running:true,...})`, so guard becomes active before server events arrive.
- A build close snapshot clears the guard and re-enables return.

## TDD

First add failing source/DOM contracts to `tests/ui-contract.test.mjs`: `buildRunning`, render synchronization, named guard, return and route use guard, restoration to `currentProjectHash`, non-blocking Chinese message, save flow navigates home then reloads, and obsolete platform switching is absent from save. Observe failure. Implement minimally. Run `node --check public/app.js`, targeted test, and `npm test`.

## Constraints

- Modify only listed files plus report.
- No blocking dialog, framework, remote dependency, subagent, or Git commit.

## Report

Write `.superpowers/sdd/2026-08-19-project-home-routing/task-4-report.md` with status, files, red/green evidence, self-review, concerns. Return only status, one-line tests, concerns.
