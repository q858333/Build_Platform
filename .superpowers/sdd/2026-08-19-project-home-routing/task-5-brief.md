# Task 5: 最终兼容验证

This is a verification-only task. Do not change production or test files.

Read `docs/superpowers/specs/2026-08-19-project-home-routing-design.md` and `docs/superpowers/plans/2026-08-19-project-home-routing.md`, then verify the current workspace.

## Required commands

1. `node --check server.mjs`
2. `node --check public/project-routing.js`
3. `node --check public/app.js`
4. `npm test`
5. Run a Node script that asserts all HTML IDs are unique.
6. Use `rg` to confirm frontend calls remain for `/api/projects`, `/api/build`, `/api/git/status`, `/api/git/pull`, `/api/git/switch`, `/api/events`.

## Design coverage audit

Report evidence for:

- Four built-in application cards through model tests.
- Empty/projects/valid/invalid Hash handling.
- Refresh restoration and fixed project detail.
- Android/iOS environment target mapping.
- Git snapshot/Pull/switch compatibility.
- Build-running return and browser-back protection.
- New project save returns home and rebuilds cards.
- Responsive 3/2/1 project grid.
- Existing build/log/Pgyer behavior remains wired.

## Report

Write `.superpowers/sdd/2026-08-19-project-home-routing/task-5-report.md` with commands, exact outcomes, coverage table, and any gaps. Return only status, test summary, gaps. Do not spawn subagents or commit.
