# Task 3: 新增工程 UI、脚本选择与参数清单

Read first:

- `docs/superpowers/specs/2026-08-20-custom-project-build-scripts-design.md`
- `server.mjs` custom script HTTP contracts and `tests/custom-build-server.test.mjs`
- Current `public/index.html`, `public/styles.css`, `public/app.js`, `tests/ui-contract.test.mjs`
- This brief is the exact task contract.

## Files

- Modify `public/index.html`
- Modify `public/styles.css`
- Modify `public/app.js`
- Modify `tests/ui-contract.test.mjs`

## Required DOM

Unique IDs:

```text
defaultBuildScriptPath
testBuildScriptPath
productionBuildScriptPath
selectDefaultBuildScriptButton
selectTestBuildScriptButton
selectProductionBuildScriptButton
clearDefaultBuildScriptButton
clearTestBuildScriptButton
clearProductionBuildScriptButton
customBuildEnv
buildParameterReference
```

- Path inputs are readonly. Each has native select and clear buttons.
- Default script is visibly required. Test/production are optional overrides.
- `buildParameterReference` is a `<details>` containing every standard and compatibility variable from the spec, grouped as 通用 / Android兼容 / iOS兼容, plus precedence and `/bin/bash` notes.
- Custom params textarea uses `KEY=VALUE`, monospace styling, and does not render entered values elsewhere.

## Browser state

- Extend the existing dialog/browser with `browserMode = "project" | "script"` and `activeScriptField = "default" | "test" | "production" | null`.
- Project mode retains the current directory listing/detection behavior unchanged.
- Script mode calls `/api/fs/files?path=<encoded>&extension=.sh`; shows directories and `.sh` files. Directory click navigates; file click writes the chosen absolute path into the active readonly input and returns to the detected-project form. It must not call project detection.
- Clear buttons affect only their own path.
- Opening/closing the add-project dialog and choosing a new candidate reset all three paths, custom text, mode and active field; no prior secret value remains in DOM state.

## Validation and save

- Implement `parseBuildEnvPreview(text)`: blank lines ignored; first `=` split; Key `^[A-Z][A-Z0-9_]*$`; duplicate Key rejected; errors include 1-based line number. Include the complete reserved key set locally for immediate UX validation, while the server remains authoritative.
- On save, require default path, valid iOS distinct schemes, valid env preview. Send:

```js
buildScripts: {
  default: defaultBuildScriptPath.value,
  test: testBuildScriptPath.value,
  production: productionBuildScriptPath.value,
},
buildEnvText: customBuildEnv.value
```

- Error UI must not echo custom values. Success/local log only reports custom script configured and parameter count, never values or raw script paths.

## Responsive/accessibility

- Script picker controls have labels and keyboard-native buttons.
- At <=640px path rows stack and buttons have min-height 44px.
- Preserve dialog focus behavior, existing project list/detail routes, Git UI and build controls.

## TDD

Extend tests first and observe RED. Cover required IDs/uniqueness, readonly/details/all variable names, browser modes and endpoint, file choice vs directory navigation, independent clear, reset/close/candidate switch, preview grammar/reserved/line number, exact save payload, no sensitive log values, responsive styles.

Required verification:

```bash
node --check public/app.js
node --test tests/ui-contract.test.mjs
npm test
```

## Constraints

- Modify only the four files listed plus `task-3-report.md`.
- No dependency, commit, subagent or unrelated restyling.

## Report

Write `.superpowers/sdd/2026-08-20-custom-project-build-scripts/task-3-report.md` with RED/GREEN evidence, files, verification, self-review, concerns. Return status, one-line tests, concerns.
