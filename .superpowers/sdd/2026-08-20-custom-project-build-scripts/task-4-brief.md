# Task 4: 使用说明、示例与最终验证

Read first:

- `docs/superpowers/specs/2026-08-20-custom-project-build-scripts-design.md`
- `lib/custom-build-config.mjs`
- Custom script sections of `server.mjs` and `public/index.html`
- Current `README.md`
- This brief is the exact task contract.

## Files

- Create `docs/custom-build-scripts.md`
- Create `examples/custom-build-android.sh`
- Create `examples/custom-build-ios.sh`
- Modify `README.md`

## Documentation

`docs/custom-build-scripts.md` must contain, in this order:

1. Adding a project and selecting required default / optional test / optional production scripts.
2. Exact selection precedence and legacy fallback explanation.
3. Full table of the 12 standard variables, values and applicability.
4. Full list/table of 11 compatibility variables.
5. Custom `KEY=VALUE` grammar, first-equals behavior, reserved-key rule, same values for both environments, `BUILD_ENV` branching.
6. Security: browse roots, `.sh`, `/bin/bash` argument-array execution, no expansion by dashboard, values/PGYER key redacted, script must not print secrets.
7. Android and iOS examples, linking the repository example files.
8. Exit code, `BUILD_OUTPUT_DIR`, artifact/log output and Pgyer conventions. Clarify that a custom script is responsible for building and uploading if desired; the dashboard only parses printed `PGYER_DOWNLOAD_URL` and `PGYER_QR_CODE_URL` markers.
9. Troubleshooting paths/permissions/missing bash-gradle-xcode-pod/variables/nonzero exit/no artifact/no QR.

No real local paths or API keys.

## Examples

- Both scripts use `#!/usr/bin/env bash` and `set -euo pipefail`.
- Validate required variables with `${VAR:?message}`.
- Android chooses `assembleDebug` for test, `assembleRelease` for production, quotes paths/args, and prints artifact/output guidance without secrets.
- iOS discovers `.xcworkspace` before `.xcodeproj`, optionally runs `pod install` when Podfile exists, archives/exports with arrays, supports optional marketing/build numbers, creates a temporary ExportOptions plist safely with cleanup, uses `release-testing`, and never prints any key.
- Scripts are syntax examples and must not depend on the user's current project paths/schemes.

## README

Add a concise link `新增工程自定义打包脚本` near existing configuration/run documentation. Do not duplicate the guide.

## Verification

```bash
bash -n examples/custom-build-android.sh
bash -n examples/custom-build-ios.sh
rg -n 'BUILD_PLATFORM|BUILD_ENV|BUILD_PROJECT_DIR|BUILD_TARGET|PGYER_API_KEY' docs/custom-build-scripts.md
node --check lib/custom-build-config.mjs
node --check lib/build-history.mjs
node --check server.mjs
node --check public/project-routing.js
node --check public/app.js
npm test
```

Also run a temp-dir injection probe with a script path containing spaces and a custom Value containing literal `$()`; execute through `/bin/bash` argument array and verify received `BUILD_ENV`, `BUILD_PROJECT_DIR`, `BUILD_TARGET`, and literal value exactly, with no command substitution side effect.

## Constraints

- Only modify/create the four listed files and `task-4-report.md`.
- No real secrets, dependencies, commits or subagents.

## Report

Write `.superpowers/sdd/2026-08-20-custom-project-build-scripts/task-4-report.md` with files, checks, injection probe evidence, self-review and concerns. Return status, one-line verification, concerns.
