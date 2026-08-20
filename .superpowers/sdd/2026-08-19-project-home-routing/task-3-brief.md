# Task 3: 项目首页路由与详情激活

Read first: `docs/superpowers/specs/2026-08-19-project-home-routing-design.md` sections “路由”, “项目卡片生成”, “状态与数据流”. Task 1 module and Task 2 DOM are complete.

## Files

- Modify `public/app.js`
- Modify `tests/ui-contract.test.mjs`

## Required imports and functions

Import `expandBuildApps`, `buildProjectHash`, `parseProjectHash`, `resolveBuildApp` from `./project-routing.js`.

Implement these named functions:

- `renderProjectHome()`
- `activateBuildApp(buildApp)`
- `renderRoute()`
- `navigateToProjects()`

Maintain `buildApps` alongside existing `projects`.

## Required project-home behavior

- `loadProjects()` fetches `/api/projects`, stores projects, calls `expandBuildApps`, renders cards, then resolves the current Hash. It must no longer auto-select the first project and show detail.
- Each application renders as a native `<button class="project-card">` with `data-project-id` and `data-app-target`. Show platform, name, project path, target summary, and a branch placeholder.
- Fetch Git status asynchronously for each unique project and update card branch text. Failure shows `分支读取失败` and never blocks card navigation. Do not call global `loadGitStatus()` for home cards because it mutates detail state.
- Card click sets `location.hash = buildProjectHash(projectId, appTarget)`.
- `retryProjectsButton` calls `loadProjects()`.
- Loading, empty, and failure states update `projectHomeMessage` and retry visibility.

## Required detail activation

- Resolve the route to a BuildApp and source project. Set `activePlatform`, `activeProject`, detail name/badge/path, hidden compatibility controls, and visible Android/iOS panel.
- Android: `appTarget` is the module, so set `activeAndroidApp` and `activeProjectTarget` to it; keep selected environment and update Gradle task.
- iOS: set `activeIosApp` from route (`student`, `teacher`, or `app`); choose Scheme matching current `activeIosBuildVariant` (`test` target contains test, production target does not), falling back to first target.
- Entering detail calls `loadGitStatus()` only after active project state is complete.
- Detail has no usable project/platform switching. Remove or do not attach click/change listeners that could switch them.

## Required routing

- On startup after projects load and on `hashchange`, call `renderRoute()`.
- Empty Hash normalizes to `#/projects`.
- Projects route: show home, hide detail.
- Valid project route: show detail, hide home, remember current project Hash for Task 4.
- Invalid route or missing app: navigate to projects and show once `项目不存在或已被移除`.
- `backToProjectsButton` calls `navigateToProjects()`; Task 4 will add the build-running guard.
- Existing initial `/api/status` and EventSource behavior remain.

## Existing feature compatibility

- Build request body remains unchanged and uses activated project/target.
- Environment selectors, Git status/Pull/switch, logs, project dialog, Pgyer remain working.
- Do not complete the save-new-project navigation change or build-running guard; those belong to Task 4.

## TDD

First extend `tests/ui-contract.test.mjs` and observe failure. Assert the import names, named functions, `hashchange`, card click Hash assignment, return navigation, invalid-project text, and absence of platform-tab switching listeners. Then implement. Run `node --check public/app.js`, targeted test, and full `npm test`.

## Constraints

- Modify only listed files plus report.
- No framework or remote dependency.
- Do not spawn subagents or commit.

## Report

Write `.superpowers/sdd/2026-08-19-project-home-routing/task-3-report.md` with status, files, red/green evidence, self-review, concerns. Return only status, one-line tests, concerns.
