# Task 1: 自定义脚本配置模型与校验

Read first:

- `docs/superpowers/specs/2026-08-20-custom-project-build-scripts-design.md`
- This brief is the exact task contract.

## Files

- Create `lib/custom-build-config.mjs`
- Create `tests/custom-build-config.test.mjs`

## Required exports

- `RESERVED_BUILD_ENV_KEYS: ReadonlySet<string>`
- `normalizeBuildScripts(input): { default: string, test: string, production: string }`
- `parseBuildEnvText(text): Record<string,string>`
- `validateBuildEnv(input): Record<string,string>`
- `validateBuildScriptPath(filePath, browseRoots): string`
- `selectBuildScript({ scripts, environment, fallbackScript }): { scriptPath, custom: boolean }`
- `createBuildEnvironment(context): Record<string,string>`
- `publicBuildConfigSummary(project): { configured, overrides, customEnvKeys }`

## Behavior

- `parseBuildEnvText` ignores blank lines, splits on the first `=`, preserves Value exactly, requires `^[A-Z][A-Z0-9_]*$`, rejects duplicate keys with a line number, and rejects reserved names.
- `validateBuildEnv` accepts only a plain object-like string map, rejects dangerous/prototype keys and reserved names, and returns a safe normalized copy.
- Reserved keys include all 12 standard variables in the spec, all 11 compatibility variables, plus `PATH`, `HOME`, `SHELL`, `PWD`, `NODE_OPTIONS`.
- Script paths are absolute, exist, are regular `.sh` files, and after `realpath` remain inside one of the `browseRoots` using an exact root or `root + path.sep` boundary. Reject symlink escapes.
- Selection order: environment override, default, fallback. Environment must be test or production. `custom` is false only for fallback.
- `createBuildEnvironment` accepts `{ customEnv, platform, environment, project:{id,name,path,gitRoot,runPodInstall}, projectTarget, appTarget, outputDir, marketingVersion, buildNumber, pgyerApiKey }`. It returns custom variables followed by all standard and compatibility variables, so system values always win. Inapplicable platform compatibility values are empty strings.
- Summary exposes only `configured`, sorted non-empty script keys in `overrides`, and sorted custom variable names; never values.

## TDD evidence

Write tests first and run them while the module is missing. Tests use `mkdtemp` and cover: first-equals parsing; blank/duplicate/invalid/prototype/reserved keys; selection priority and invalid environment; absolute/root-prefix/symlink/extension/regular-file checks; system-over-custom precedence; Android/iOS mappings; summary secret exclusion.

Required verification:

```bash
node --check lib/custom-build-config.mjs
node --test tests/custom-build-config.test.mjs
npm test
```

## Constraints

- Modify only the two listed files and `task-1-report.md`.
- No external packages, Git commit or subagents.

## Report

Write `.superpowers/sdd/2026-08-20-custom-project-build-scripts/task-1-report.md` with RED/GREEN evidence, files, verification, self-review and concerns. Return only status, one-line tests and concerns.
