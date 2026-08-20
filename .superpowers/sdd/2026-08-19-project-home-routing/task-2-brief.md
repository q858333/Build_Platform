# Task 2: 两级页面结构与视觉

Read first: `docs/superpowers/specs/2026-08-19-project-home-routing-design.md` sections “项目首页”, “项目打包页”, and “DOM 与代码组织”. Task 1 already created `public/project-routing.js`; do not modify it.

## Files

- Modify `public/index.html`
- Modify `public/styles.css`
- Modify `tests/ui-contract.test.mjs`

## Required DOM

- `#projectHomeView` appears before `#buildDetailView`.
- Home contains `#projectCards`, `#projectHomeMessage`, `#retryProjectsButton`, and the existing `#addProjectButton`.
- Detail contains `#backToProjectsButton`, `#detailProjectName`, `#detailPlatformBadge`, and all existing build/Git/log/Pgyer controls.
- Keep every existing ID exactly once. In particular `projectSelect`, `projectTargetSelect`, `androidTab`, and `iosTab` remain as hidden compatibility controls; do not delete them.
- The existing project dialog remains outside or alongside both views and retains all IDs.
- `projectHomeView` is initially visible; `buildDetailView` initially has `hidden`.

## Required layout/style

- Home header: product identity, title “可打包项目”, explanatory text, 新增工程 button.
- Responsive `.project-grid`: desktop 3 columns where space permits, at max-width 900px 2 columns, at max-width 640px 1 column.
- Style hooks: `.view[hidden]`, `.project-card`, `.project-card-platform`, `.detail-breadcrumb`, `.detail-project-heading`, loading/empty/error message states.
- Cards will later be rendered as native `button`; provide hover and `:focus-visible` styles.
- Detail page keeps the current console visual system. Remove visible project selection and platform switching; show fixed detail heading instead.

## TDD

Before HTML/CSS production edits, extend `tests/ui-contract.test.mjs` to assert all new IDs, view order, initial hidden state, retained existing IDs, and required CSS hooks/breakpoints. Run the test and observe failure. Then implement and run targeted test plus `npm test`.

## Constraints

- Do not modify JavaScript in this task.
- Do not introduce framework, remote font, script, or icon dependency.
- Do not spawn subagents.
- This directory is not a Git repository; do not commit.

## Report

Write `.superpowers/sdd/2026-08-19-project-home-routing/task-2-report.md` with: status, files changed, red/green evidence, self-review, concerns. Return only status, one-line tests, concerns.
