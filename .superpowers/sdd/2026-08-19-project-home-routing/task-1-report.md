# Task 1 Report: 路由与应用卡片模型

## Status

Complete.

## Files changed

- Created `public/project-routing.js`.
- Created `tests/project-routing.test.mjs`.
- Created this required report.

## Red test evidence

After adding the tests first, `node --test tests/project-routing.test.mjs` exited with code 1. Node reported `ERR_MODULE_NOT_FOUND` for the not-yet-created `public/project-routing.js`; 0 tests passed and 1 test file failed.

## Green test evidence

- `node --test tests/project-routing.test.mjs`: exit code 0; 7 tests passed, 0 failed.
- `npm test`: exit code 0; 24 tests passed, 0 failed.

## Self-review

- `expandBuildApps` returns objects with exactly the eight required `BuildApp` fields. Android targets expand independently, while each iOS project produces one card and a combined target summary.
- iOS target inference checks the lower-cased project name/path for `teacher`, then maps other built-in iOS projects to `student`, and otherwise uses `app`.
- Hash construction encodes both dynamic path segments. Parsing accepts empty/project-list hashes, strictly rejects extra or missing segments, and catches malformed percent encoding.
- Resolution requires both `projectId` and `appTarget`, returning `null` for non-project routes and missing matches.
- No framework or remote dependency was introduced, and implementation changes are confined to the brief-listed source/test files plus this required report.

## Concerns

None.
