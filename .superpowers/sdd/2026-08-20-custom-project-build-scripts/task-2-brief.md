# Task 2: 服务端保存、文件浏览与构建执行

Read first:

- `docs/superpowers/specs/2026-08-20-custom-project-build-scripts-design.md`
- `lib/custom-build-config.mjs` and its tests
- This brief is the exact task contract.

## Files

- Modify `server.mjs`
- Modify `tests/build-history-server.test.mjs` only where existing spawn/lifecycle assertions need the new invocation shape
- Create `tests/custom-build-server.test.mjs`

## Contracts

- Import and consume Task 1 helpers; do not duplicate their validation logic.
- `POST /api/projects/save` accepts `{ buildScripts, buildEnvText }`. For every newly saved or re-saved detected project, `buildScripts.default` is required. Validate every non-empty path against configured browse roots. Parse text with `parseBuildEnvText`, persist normalized `buildScripts` and `buildEnv`.
- Legacy records without `buildScripts` remain buildable through platform system fallback.
- `GET /api/projects` must use an explicit client serializer and expose only `buildConfigSummary`; it must not return `buildEnv` values or raw script paths. Internal lookup must retain full fields.
- Add `GET /api/fs/files?path=<dir>&extension=.sh` returning `{ok:true,path,parent,directories:[{name,path}],files:[{name,path}]}`. Only `.sh` is accepted. Use browse-root containment. Files require `Dirent.isFile()`. Sort stable by name.
- Build selection: environment override, default, legacy platform fallback. Revalidate a selected custom path immediately before spawn. If an explicitly configured path has become invalid, fail and release the reserved build slot; do not silently fallback.
- Custom execution is exactly `spawn("/bin/bash", [scriptPath], { cwd: project.path, env, stdio })`. System scripts keep their existing invocation/cwd behavior.
- Build environment is `{...process.env, ...createBuildEnvironment(context)}` so system contract values win over process keys. Context maps current platform/environment/project/target/app/output/version/build number/Pgyer key.
- Preserve single-run token safety, async history queue/revision, Git lookup timeout, stdout/stderr, QR parsing and terminal logs.
- Do not log or serialize custom variable values or Pgyer key.

## TDD

Write tests first and observe RED. Prefer exported pure server helpers under the existing self-test/import guard for executable behavior. Cover:

- save default required, overrides optional, all non-empty paths validated, persistence fields;
- client serializer has summary only and JSON contains no secret/raw script path;
- file listing only `.sh`, directory navigation, stable sort, invalid extension/root;
- selection and legacy fallback;
- custom script `/bin/bash` argument-array/cwd/env shape;
- runtime deletion/invalid path releases build slot before spawn;
- standard values override custom/process keys;
- child nonzero still follows failed history completion;
- existing system scripts still execute unchanged.

Required verification:

```bash
node --check server.mjs
node --test tests/custom-build-server.test.mjs tests/build-history-server.test.mjs
npm test
```

## Constraints

- Only modify the three listed implementation/test files and `task-2-report.md`.
- No dependencies, commits, subagents or unrelated refactors.

## Report

Write `.superpowers/sdd/2026-08-20-custom-project-build-scripts/task-2-report.md` with RED/GREEN evidence, exact files, verification, self-review and concerns. Return only status, one-line tests, concerns.
