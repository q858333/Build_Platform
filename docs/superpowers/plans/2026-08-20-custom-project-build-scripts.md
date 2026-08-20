# 新增工程自定义打包脚本 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增工程时可选择默认及环境覆盖 Shell 脚本、配置自定义环境变量，并在安全校验后用标准参数执行，同时交付完整使用说明。

**Architecture:** 新建纯函数模块负责脚本路径、优先级、自定义变量和执行环境，避免继续扩大 `server.mjs` 的规则职责。服务端保存经过规范化的配置，项目列表只暴露非敏感摘要；构建生命周期复用现有协调器和历史队列，通过 `/bin/bash` 参数数组执行实际脚本。前端扩展现有新增工程弹窗和文件浏览接口，不改变目录识别流程。

**Tech Stack:** Node.js ES Modules、原生 HTML/CSS/JavaScript、Bash、`node:test`

**Spec:** `docs/superpowers/specs/2026-08-20-custom-project-build-scripts-design.md`

## Global Constraints

- 新增或重新保存工程时默认脚本必填，测试、正式脚本可为空；环境脚本优先于默认脚本。只有没有新字段的升级前旧工程回退系统通用脚本。
- 自定义脚本必须是 `PROJECT_BROWSE_ROOTS` 内存在的普通 `.sh` 文件。
- 固定使用 `spawn("/bin/bash", [scriptPath], options)`，不得拼接 Shell 命令。
- 自定义环境变量不得覆盖标准、兼容或服务端保留变量；系统变量最后合并。
- 自定义 Value 不展开、不求值、不写入日志。
- 敏感变量值不得出现在 `/api/projects`、构建日志或错误消息中。
- 未配置新字段的现有工程继续使用当前平台通用脚本。
- 保留单构建槽、Git、历史记录、SSE、蒲公英和 Hash 路由行为。
- 不新增第三方依赖。
- 当前目录不是 Git 仓库，因此不执行提交步骤。

---

### Task 1: 自定义脚本配置模型与校验

**Files:**
- Create: `lib/custom-build-config.mjs`
- Create: `tests/custom-build-config.test.mjs`

**Interfaces:**
- Produces: `RESERVED_BUILD_ENV_KEYS: ReadonlySet<string>`。
- Produces: `normalizeBuildScripts(input): { default: string, test: string, production: string }`。
- Produces: `parseBuildEnvText(text): Record<string,string>`，供前端规则测试和文档示例对齐。
- Produces: `validateBuildEnv(input): Record<string,string>`，接受对象并返回无原型污染风险的规范化副本。
- Produces: `validateBuildScriptPath(filePath, browseRoots): string`。
- Produces: `selectBuildScript({ scripts, environment, fallbackScript }): { scriptPath, custom: boolean }`。
- Produces: `createBuildEnvironment(context): Record<string,string>`，先放自定义变量、再放标准与兼容变量。
- Produces: `publicBuildConfigSummary(project): { configured, overrides, customEnvKeys }`，只返回变量名，不返回值。

- [ ] **Step 1: 编写脚本配置失败测试**

使用 `mkdtemp` 创建允许根目录、合法 `.sh`、非 `.sh`、目录和根目录外文件。测试以下具体断言：

```js
assert.equal(selectBuildScript({
  scripts: { default: "/a/default.sh", test: "/a/test.sh", production: "" },
  environment: "test",
  fallbackScript: "/system.sh",
}).scriptPath, "/a/test.sh");
assert.equal(selectBuildScript({ scripts: {}, environment: "production", fallbackScript: "/system.sh" }).scriptPath, "/system.sh");
assert.deepEqual(parseBuildEnvText("API_HOST=https://a=b\nFLAG=yes"), { API_HOST: "https://a=b", FLAG: "yes" });
assert.throws(() => parseBuildEnvText("BUILD_ENV=bad"), /保留参数/);
assert.deepEqual(publicBuildConfigSummary({ buildEnv: { API_TOKEN: "secret" } }).customEnvKeys, ["API_TOKEN"]);
assert.doesNotMatch(JSON.stringify(publicBuildConfigSummary({ buildEnv: { API_TOKEN: "secret" } })), /secret/);
```

覆盖空行、重复 Key 和行号、非法 Key、`__proto__`、标准参数与所有兼容参数冲突、测试/正式/默认/旧工程回退优先级、绝对路径、允许根边界、符号链接逃逸、普通文件、`.sh` 扩展名，以及系统变量覆盖自定义变量。

- [ ] **Step 2: 运行测试确认 RED**

Run: `node --test tests/custom-build-config.test.mjs`

Expected: FAIL，提示 `lib/custom-build-config.mjs` 或导出不存在。

- [ ] **Step 3: 实现纯函数模型**

实现常量键集合，至少包括设计文档中的 12 个标准变量、11 个兼容变量以及 `PATH`、`HOME`、`SHELL`、`PWD`、`NODE_OPTIONS`。路径校验使用 `realpath` 后按 `root + path.sep` 边界判断，避免前缀和符号链接逃逸。`createBuildEnvironment` 的输入结构固定为：

```js
{
  customEnv,
  platform,
  environment,
  project: { id, name, path, gitRoot, runPodInstall },
  projectTarget,
  appTarget,
  outputDir,
  marketingVersion,
  buildNumber,
  pgyerApiKey
}
```

返回对象同时包含标准与兼容变量；非当前平台变量为空字符串。

- [ ] **Step 4: 运行专项与全量测试**

Run: `node --check lib/custom-build-config.mjs && node --test tests/custom-build-config.test.mjs && npm test`

Expected: 全部 PASS。

### Task 2: 服务端保存、文件浏览与构建执行

**Files:**
- Modify: `server.mjs`
- Modify: `tests/build-history-server.test.mjs`
- Create: `tests/custom-build-server.test.mjs`

**Interfaces:**
- Consumes: Task 1 的全部纯函数接口。
- Produces: `GET /api/fs/files?path=<dir>&extension=.sh`，返回允许目录内的子目录和 `.sh` 普通文件，且不泄露根目录外路径。
- Extends: `POST /api/projects/save` 接收 `buildScripts` 和 `buildEnvText`，保存规范化 `buildScripts`、`buildEnv`。
- Extends: `GET /api/projects` 仅附加 `buildConfigSummary`，不返回 `buildEnv` 值。
- Extends: `POST /api/build` 根据环境选择脚本并注入 Task 1 环境。

- [ ] **Step 1: 编写服务端失败测试**

新增可执行纯行为测试和精确契约测试，验证：

```js
assert.deepEqual(resolveProjectBuildScript(project, "test", "/system.sh"), {
  scriptPath: project.buildScripts.test,
  custom: true,
});
```

并覆盖：保存时默认脚本必填且三条非空路径全部校验；测试/正式空路径合法；保存后配置进入 `projects.json`；列表响应只有摘要；文件浏览只返回 `.sh`；构建前再次校验；自定义脚本以 `/bin/bash` 和单独参数执行；`cwd` 为工程目录；脚本不存在时在 spawn 前释放协调器槽；自定义变量不会覆盖标准变量；现有无配置旧工程仍使用 `outputs/build_student_debug.sh` 或 `outputs/build_ios.sh`；非零退出码仍完成失败历史。

- [ ] **Step 2: 运行测试确认 RED**

Run: `node --test tests/custom-build-server.test.mjs tests/build-history-server.test.mjs`

Expected: FAIL，提示缺少文件接口、配置保存或自定义脚本执行。

- [ ] **Step 3: 接入配置保存和安全列表响应**

在 `saveProjectRequest` 中先调用 Task 1 规范化与校验函数，再写 `projects.json`。`allProjects()` 对保存工程进行显式字段投影：保留构建需要的服务端内部对象，但 HTTP 响应使用独立 `serializeProjectForClient(project)`，只附加：

```js
buildConfigSummary: {
  configured: true,
  overrides: ["default", "production"],
  customEnvKeys: ["API_HOST", "API_TOKEN"]
}
```

不得序列化 `buildEnv` 值。

- [ ] **Step 4: 增加受限 `.sh` 文件浏览接口**

复用 `resolveBrowsableDirectory` 的根目录边界，列出子目录和通过 `Dirent.isFile()`、扩展名检查的 `.sh` 文件。响应结构固定：

```js
{ ok: true, path, parent, directories: [{ name, path }], files: [{ name, path }] }
```

路径不存在、越界或扩展名不是 `.sh` 返回 400，不在错误中暴露允许根以外的信息。

- [ ] **Step 5: 接入构建脚本解析和环境变量**

在请求参数和工程目标校验后解析实际脚本；自定义脚本再次通过 `validateBuildScriptPath`。系统脚本仍按现有存在性检查。使用：

```js
const executable = custom ? "/bin/bash" : scriptPath;
const args = custom ? [scriptPath] : [];
const child = spawn(executable, args, {
  cwd: custom ? project.path : __dirname,
  env: { ...process.env, ...createBuildEnvironment(context) },
  stdio: ["ignore", "pipe", "pipe"],
});
```

所有可能失败的 await/校验必须位于协调器 token 的 `try/finally` 保护内。子进程成功启动后沿用现有 close token 隔离和历史完成队列。

- [ ] **Step 6: 运行专项与全量测试**

Run: `node --check server.mjs && node --test tests/custom-build-server.test.mjs tests/build-history-server.test.mjs && npm test`

Expected: 全部 PASS，现有构建历史并发和超时测试不得回归。

### Task 3: 新增工程 UI、脚本选择与参数清单

**Files:**
- Modify: `public/index.html`
- Modify: `public/styles.css`
- Modify: `public/app.js`
- Modify: `tests/ui-contract.test.mjs`

**Interfaces:**
- Consumes: `GET /api/fs/files?path&extension=.sh`。
- Sends: `POST /api/projects/save` 的 `buildScripts` 和 `buildEnvText`。
- Produces: `parseBuildEnvPreview(text)`，在提交前显示行号明确的格式错误；服务端校验仍为最终权威。

- [ ] **Step 1: 增加 UI 契约失败测试**

为以下唯一 DOM ID 编写断言：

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

断言路径输入只读、选择/清除按钮为原生 button、参数参考使用 `<details>`，并包含全部标准及兼容变量名称。断言 `app.js` 请求 `/api/fs/files`、保存 `buildScripts/buildEnvText`、在工程候选切换和弹窗关闭时正确重置状态。

- [ ] **Step 2: 运行 UI 测试确认 RED**

Run: `node --test tests/ui-contract.test.mjs`

Expected: FAIL，提示脚本配置控件和文件选择逻辑缺失。

- [ ] **Step 3: 增加表单结构和响应式样式**

在现有 iOS Scheme 区域之后增加“打包脚本”分组。三个路径行统一使用只读输入、选择按钮和清除按钮；自定义变量使用带等宽字体的 textarea；参数清单用 `<details>` 分为“通用”“Android 兼容”“iOS 兼容”。在 640px 断点将路径行堆叠，按钮保持至少 44px 点击高度。

- [ ] **Step 4: 实现脚本文件选择状态机**

保留当前目录浏览模式变量，增加 `browserMode = "project" | "script"` 和 `activeScriptField = "default" | "test" | "production" | null`。选择脚本时打开同一 dialog 的文件模式；目录点击继续浏览，`.sh` 文件点击写入对应只读输入并返回工程表单，不触发工程识别。清除按钮只清对应字段。

- [ ] **Step 5: 实现参数预校验和保存负载**

提交前逐行解析 `customBuildEnv.value`，发现缺少 `=`、非法 Key、重复 Key 时调用现有 `setProjectDialogError`，错误包含行号。保存负载增加：

```js
buildScripts: {
  default: defaultBuildScriptPath.value,
  test: testBuildScriptPath.value,
  production: productionBuildScriptPath.value,
},
buildEnvText: customBuildEnv.value
```

不把敏感值写入本地日志。保存成功后的日志只说明“已配置自定义脚本/参数数量”。

- [ ] **Step 6: 运行 UI 专项与全量测试**

Run: `node --check public/app.js && node --test tests/ui-contract.test.mjs && npm test`

Expected: 全部 PASS，DOM ID 唯一性测试继续通过。

### Task 4: 使用说明、示例与最终验证

**Files:**
- Create: `docs/custom-build-scripts.md`
- Create: `examples/custom-build-android.sh`
- Create: `examples/custom-build-ios.sh`
- Modify: `README.md`

**Interfaces:**
- Documents: Task 1 标准变量、兼容变量和保留规则。
- Demonstrates: 可直接复制修改的 Android/iOS Bash 脚本；示例不包含真实路径或密钥。

- [ ] **Step 1: 编写使用说明文档**

文档必须依次包含：配置步骤、三层优先级、标准参数表、兼容参数表、自定义参数语法、安全注意事项、Android 示例、iOS 示例、退出码/产物/蒲公英约定、常见错误排查。明确脚本由 `/bin/bash` 执行，推荐 `set -euo pipefail`，成功返回 0、失败返回非零。

- [ ] **Step 2: 添加最小示例脚本**

Android 示例必须验证 `BUILD_PROJECT_DIR`、`BUILD_TARGET`、`BUILD_ENV`，执行：

```bash
task=":${BUILD_TARGET}:assembleDebug"
[[ "$BUILD_ENV" == "production" ]] && task=":${BUILD_TARGET}:assembleRelease"
cd "$BUILD_PROJECT_DIR"
./gradlew "$task"
```

iOS 示例必须验证 `BUILD_PROJECT_DIR`、`BUILD_TARGET`、`BUILD_ENV`，可选执行 `pod install`，使用数组传递 workspace/project、版本号参数，并用 `xcodebuild archive` 与 `-exportArchive`。示例只演示产物输出，不自行打印任何 Key。

- [ ] **Step 3: 在 README 增加入口**

在现有运行和配置说明附近新增：

```markdown
- [新增工程自定义打包脚本](docs/custom-build-scripts.md)
```

- [ ] **Step 4: 校验文档与脚本**

Run:

```bash
bash -n examples/custom-build-android.sh
bash -n examples/custom-build-ios.sh
rg -n 'BUILD_PLATFORM|BUILD_ENV|BUILD_PROJECT_DIR|BUILD_TARGET|PGYER_API_KEY' docs/custom-build-scripts.md
```

Expected: 两个脚本语法退出码 0；说明文档包含所有列出的参数且不包含 `config/build.env` 中真实 Key 的值。

- [ ] **Step 5: 最终完整验证**

Run:

```bash
node --check lib/custom-build-config.mjs
node --check lib/build-history.mjs
node --check server.mjs
node --check public/project-routing.js
node --check public/app.js
bash -n examples/custom-build-android.sh
bash -n examples/custom-build-ios.sh
npm test
```

再执行临时目录集成探针：创建带空格路径的 `.sh`，通过配置模块校验和选择，使用 `/bin/bash` 参数数组运行，将收到的 `BUILD_ENV`、`BUILD_PROJECT_DIR`、`BUILD_TARGET` 写到临时文件；确认退出码 0、值完全一致且未执行 Value 中的 `$()` 文本。

Expected: 所有命令退出码 0，测试失败数为 0，临时探针无命令注入。
