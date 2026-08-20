# Task 3: 项目首页列表与最后构建状态

Read the complete design, plan, current UI files, routing helper and existing UI tests before editing.

## Files

- Modify `public/index.html`
- Modify `public/styles.css`
- Modify `public/app.js`
- Modify `tests/ui-contract.test.mjs`

## Required behavior

- Keep `#projectCards`, change it to `.project-list`; remove project-card/grid home presentation.
- Render Android and iOS grouped application rows, exactly one BuildApp per row.
- Each row is one native button, keyboard accessible, with no nested interactive element.
- Desktop columns: platform, project/app, Git branch, last build time, environment, status, action. Group headings/header align appropriately.
- Fetch `/api/build-history` after projects load and whenever project home is rendered/re-entered. Merge by existing `app.key` (`projectId:appTarget`).
- Render base rows immediately with Git/history loading placeholders. Git and history requests update independently.
- Status mapping: running blue, success green, failed red, never gray; malformed records/history failure use error/read-failed state without clearing projects or Git data.
- running uses `startedAt`; terminal uses `finishedAt`; valid dates use `<time datetime="...">`; no record shows `--`, `--`, `从未打包`; environment labels 测试/正式.
- Escape all dynamic text. Preserve existing hash navigation and project detail selection.
- SSE transition from running to terminal and successful `navigateToProjects()` return refresh history. Use a generation/token guard so stale responses cannot overwrite a newer project render.
- At <=900px simplify columns; <=640px rows stack with `data-label` label/value presentation.
- Preserve all existing detail UI, build controls, Git refresh/pull/branches, logs and Pgyer behavior.

## TDD

First extend `tests/ui-contract.test.mjs` and observe RED. Tests must cover DOM/classes, no `.project-grid`, row button/no nested button, history fetch/render function names, statuses/time/environment, refresh triggers/token protection, and 900/640 breakpoints. Add behavior-focused pure helper tests if functions can be safely extracted/exported without changing browser execution; do not rely solely on vague regex.

Run:

```bash
node --check public/app.js
node --test tests/ui-contract.test.mjs
npm test
```

## Constraints

- Modify only the four listed UI/test files plus task report.
- No packages, Git commits, subagents, or unrelated restyling.

## Report

Write `.superpowers/sdd/2026-08-20-project-list-build-history/task-3-report.md` with RED/GREEN evidence, files, verification, self-review and concerns. Return status, test summary, concerns.
