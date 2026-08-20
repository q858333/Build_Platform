# SDD ledger — plan: docs/superpowers/plans/2026-08-19-project-home-routing.md

## Setup

- Worktree: unavailable because this directory is not a Git repository; user selected execution in the shared project directory.
- Review packages: use task briefs, implementer reports, direct file inspection, and test output instead of Git ranges.
- Baseline: `npm test` — 17 passed, 0 failed.

## Pre-flight interface scan

| Tasks | Shared file/interface | Finding |
|---|---|---|
| 1 → 3 | `project-routing.js` exports consumed by `app.js` | Names and return fields agree. |
| 2 → 3 | New view DOM IDs consumed by routing renderer | IDs agree. |
| 2 → 4 | Home/detail controls and project dialog | No conflict; Task 4 completes behavior. |
| 3 → 4 | `renderRoute`, `buildRunning`, active Hash | Task 4 extends state without changing Task 3 interfaces. |
| 3 → 5 | Hash routing and API calls | Verification matches produced behavior. |
| 4 → 5 | Navigation guard and new-project flow | Verification matches produced behavior. |
| Task 1 | Test and module signatures | Internally consistent. |
| Task 2 | Existing IDs retained while project selectors become hidden | Internally consistent; hidden compatibility elements remain accessible to JS only. |
| Task 3 | Route activation and existing selection state | Internally consistent. |
| Task 4 | Non-blocking build navigation guard | Internally consistent. |
| Task 5 | Static verification only | Internally consistent. |

## Task progress

- Task 1: complete — model tests 7/7, full suite 24/24; review Spec PASS, Quality APPROVED.
- Task 1: minor (deferred): iOS test does not assert all eight output fields.
- Task 1: minor (deferred): `/#/projects` compatibility form is implemented but not directly tested.
- Task 2: complete — UI contract 13/13, full suite 27/27; review Spec PASS, Quality APPROVED.
- Task 2: minor (deferred): current-project path card has slightly tight bottom spacing.
- Task 3: fix round 1/5 (1 addressed, 0 open — stale Git response across route changes; tests 32/32).
- Task 3: complete — re-review ADDRESSED; no Critical/Important breakage.
- Task 3: concern (not blocking): async race regression is enforced by source contract because the project has no browser DOM test harness.
- Task 4: fix round 1/5 (1 addressed, 0 open — EventSource disconnect cleared build-running guard; tests 37/37).
- Task 4: complete — re-review ADDRESSED; no Critical/Important breakage.
- Task 4: concern (not blocking): Hash/EventSource interactions are covered by source contracts because the project has no browser DOM harness.
- Task 5: fix round 1/5 (2 addressed, 0 open — reproducible DOM/API evidence commands).
- Task 5: complete — re-review ADDRESSED; syntax checks pass, tests 37/37, 59 unique IDs, six API families retained.
- Task 5: non-blocking gaps: no browser E2E; environment mapping lacks dedicated behavioral DOM test; no live Git/build/SSE/Pgyer integration in sandbox.
- Final review: initial Not Ready; seven findings entered one concentrated fix pass.
- Final fix: all original findings addressed after one addendum for snapshot ordering/identity restore and dialog error visibility.
- Final release gate: Ready — 0 Critical, 0 Important, 0 blocking Minor.
- Final controller verification: 48/48 tests, four JavaScript syntax checks, 63/63 unique DOM IDs, six API families retained.
