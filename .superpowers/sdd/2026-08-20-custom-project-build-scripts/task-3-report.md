# Task 3 Report

## Status

Implemented the add-project custom build script UI, script-file browser mode, custom environment preview validation, exact save payload, reset behavior, accessibility labels, and mobile layout required by the brief.

## RED evidence

After adding the Task 3 UI contract tests and before production changes:

```text
node --test tests/ui-contract.test.mjs
tests 40, pass 32, fail 8
```

The eight failures were the expected missing-feature failures: required IDs/readonly controls, parameter details, textarea/mobile styles, `parseBuildEnvPreview`, script browser mode, independent clear/reset behavior, and save payload/log privacy.

## GREEN evidence

```text
node --check public/app.js
exit 0

node --test tests/ui-contract.test.mjs
tests 40, pass 40, fail 0

npm test
tests 111, pass 111, fail 0
```

## Files

- `public/index.html`
- `public/styles.css`
- `public/app.js`
- `tests/ui-contract.test.mjs`
- `.superpowers/sdd/2026-08-20-custom-project-build-scripts/task-3-report.md`

## Self-review

- All required IDs are unique; the three paths are readonly and have native select/clear buttons.
- Project browsing retains `/api/fs/directories` and detection; script mode uses `/api/fs/files` with `extension=.sh`, navigates directories, and selects files without detection.
- Opening/closing the dialog and changing candidate clear all script paths and custom text, and reset browser mode/active field.
- Preview parsing ignores blank lines, splits at the first equals, validates key grammar, rejects duplicates and the complete server reserved set, and reports one-based line numbers.
- Save requires the default script, distinct iOS schemes, and valid custom parameters; it sends the exact `buildScripts` and `buildEnvText` contract.
- Success/log text reports only configuration and parameter count. Custom values and raw script paths are not logged or rendered elsewhere.
- At 640px script rows stack and buttons have a 44px minimum height.
- No dependencies, commits, subagents, or unrelated restyling were introduced.

## Concerns

- Automated tests validate the browser/UI contract statically plus the parser behavior directly; this task did not add a browser automation dependency, so final native dialog interaction remains a manual smoke-test opportunity.
- The workspace has no discoverable Git metadata, so `git diff --check` was unavailable; scope was controlled by editing only the brief-authorized files.

## Fix round 1

Addressed `task-3-review.md` findings with a second strict RED/GREEN cycle.

RED after adding review regression tests:

```text
node --test tests/ui-contract.test.mjs
tests 43, pass 39, fail 4
```

The failures directly covered missing field-specific accessible names, missing executable request-identity behavior, missing response generation guards, and unsafe interpolated browser/save error handling.

Implemented:

- Added distinct default/test/production `aria-label` values to all six select/clear buttons.
- Added a monotonic browser request generation plus captured mode/field context.
- Added pure `isActiveBrowserRequest(request, current)` validation and used it after fetch, after JSON parsing, and before error display.
- Invalidated outstanding requests on every navigation, reset, close/reopen, candidate change, mode/field switch, and file selection.
- Stale responses and stale errors now exit silently.
- Browser/script/save failures now use fixed safe dialog and local-log text; server error strings, absolute paths, and custom values are not forwarded.

GREEN verification:

```text
node --check public/app.js
exit 0

node --test tests/ui-contract.test.mjs
tests 43, pass 43, fail 0

npm test
tests 114, pass 114, fail 0
```

## Final review fix — visual masking while editing

Added a true visual masking layer for sensitive custom build parameters without changing the submitted value.

RED after adding the masking regression tests:

```text
node --test tests/ui-contract.test.mjs
tests 46, pass 41, fail 5
```

Implemented:

- Added pure `maskSensitiveBuildEnvText(text)`. Keys containing `KEY`, `TOKEN`, `SECRET`, or `PASSWORD` retain the key, first equals sign, and line endings while each Unicode Value character becomes `•`; empty Values remain empty.
- Wrapped the accessible real textarea in an overlay editor with one `aria-hidden` preview `<pre>`.
- The preview receives only masked text. When sensitive non-empty Values exist, the textarea text becomes transparent while its caret remains visible; without sensitive Values the textarea renders normally and the preview is empty.
- Input refreshes the preview and `has-sensitive` state, scrolling is synchronized, and reset clears preview text, class, and scroll state.
- Save continues to send `customBuildEnv.value`, preserving the original text exactly.
- Updated `docs/custom-build-scripts.md` to explain that masking is visual only and scripts must still never print secrets.

GREEN verification:

```text
node --check public/app.js
exit 0

node --test tests/ui-contract.test.mjs
tests 46, pass 46, fail 0

npm test
tests 117, pass 117, fail 0
```
