# Task 1: 路由与应用卡片模型

Read first: `docs/superpowers/specs/2026-08-19-project-home-routing-design.md` sections “路由” and “项目卡片生成”.

## Files

- Create `public/project-routing.js`
- Create `tests/project-routing.test.mjs`

## Required interfaces

- `expandBuildApps(projects): BuildApp[]`
- `buildProjectHash(projectId, appTarget): string`
- `parseProjectHash(hash): Route`
- `resolveBuildApp(apps, route): BuildApp|null`
- `BuildApp` exactly: `{ key, projectId, platform, appTarget, name, projectName, path, targetSummary }`

## Required behavior

- Android: every target becomes a card. Name `${project.name} · ${target.label}`.
- iOS: one application card per project; do not split test and production schemes.
- iOS app target: infer `teacher` when combined name/path contains `teacher`; built-in student project becomes `student`; otherwise `app`.
- `/#/projects` and empty hash parse as projects view.
- `/#/project/{projectId}/{appTarget}` uses encode/decodeURIComponent and parses as project view.
- Malformed/unrecognized hashes return `{ view: "invalid" }` without throwing.
- `resolveBuildApp` returns matching projectId/appTarget or null.

## TDD

Write tests first and observe failure. Cover Android student/teacher expansion, built-in iOS student/teacher cards, Unicode/space Hash round trip, invalid Hash, and missing project resolution. Run `node --test tests/project-routing.test.mjs`, then full `npm test`.

## Constraints

- No framework or remote dependency.
- Do not modify files outside the two listed files.
- Do not spawn subagents.
- This directory is not a Git repository; do not commit.

## Report

Write `.superpowers/sdd/2026-08-19-project-home-routing/task-1-report.md` with: status, files changed, red test evidence, green test evidence, self-review, concerns. Return only status, one-line test summary, concerns.
