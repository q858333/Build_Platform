# 项目列表与最后构建状态 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将项目首页改为一行一个应用的响应式列表，并永久保存、展示每个应用最后一次构建时间、环境和状态。

**Architecture:** 新建独立的构建历史存储模块，以版本化 JSON 和原子重命名持久化；`server.mjs` 在构建开始/结束时更新历史并提供只读接口。前端保留现有 Hash 路由，将首页卡片渲染替换为列表行，并异步合并 Git 分支和构建历史。

**Tech Stack:** Node.js、原生 HTML/CSS/JavaScript ES Modules、`node:test`

**Spec:** `docs/superpowers/specs/2026-08-20-project-list-build-history-design.md`

## Global Constraints

- 每个 BuildApp 一行，Android 学生/老师和 iOS 学生/老师分别记录。
- 历史文件固定为 `config/build-history.json`，格式版本为 `1`。
- 写入必须使用同目录临时文件加原子重命名，权限 `0600`。
- 服务重启后历史必须保留；遗留 `running` 必须恢复为 `failed`。
- 历史读写失败不得阻止真实构建。
- 首页整行可点击并支持键盘，不能嵌套按钮。
- 保留现有 Hash 路由、Git、Pull Rebase、分支、构建保护、日志和蒲公英功能。
- 不引入数据库、前端框架或远程依赖。
- 当前目录不是 Git 仓库，因此不执行提交步骤。

---

### Task 1: 构建历史存储模块

**Files:**
- Create: `lib/build-history.mjs`
- Create: `tests/build-history.test.mjs`

**Interfaces:**
- Produces: `buildHistoryKey(projectId, appTarget): string`。
- Produces: `createBuildHistoryStore(filePath, options?): BuildHistoryStore`。
- `BuildHistoryStore` 方法：`read()`、`start(input)`、`finish(key, result)`、`recoverInterrupted()`。
- `options` 支持注入 `now(): Date` 和 `warn(message)`，用于确定性测试和错误报告。

- [ ] **Step 1: 编写失败的模型与文件测试**

测试必须使用 `mkdtemp` 临时目录，覆盖：

```js
assert.equal(buildHistoryKey("default-android", "student"), "default-android:student");
assert.equal(store.start(input).status, "running");
assert.equal(store.finish(key, { status: "success" }).durationMs, 510000);
assert.equal(store.read().records[key].status, "success");
```

并覆盖两个 appTarget 互不覆盖、失败状态、文件不存在、损坏 JSON 降级、非法结构降级、临时文件不残留、权限、遗留 running 恢复。

- [ ] **Step 2: 运行测试并确认失败**

Run: `node --test tests/build-history.test.mjs`

Expected: FAIL，提示模块或导出函数不存在。

- [ ] **Step 3: 实现最小存储模块**

文件文档固定为：

```js
{ version: 1, records: { [key]: record } }
```

只接受 `running|success|failed`；`start()` 写入开始记录；`finish()` 保留原开始时间并计算非负 `durationMs`；`recoverInterrupted()` 将所有 running 改为 failed。每次写入使用唯一临时文件、`mode: 0o600`、`renameSync`，失败时清理自身临时文件并通过 `warn` 报告。

- [ ] **Step 4: 运行专项与全量测试**

Run: `node --test tests/build-history.test.mjs && npm test`

Expected: 全部 PASS。

### Task 2: 服务端构建生命周期与历史接口

**Files:**
- Modify: `server.mjs`
- Create: `tests/build-history-server.test.mjs`

**Interfaces:**
- Consumes: Task 1 `BuildHistoryStore`。
- Produces: `GET /api/build-history` → `{ ok: true, records }`。
- 构建开始输入包括 `{ projectId, appTarget, platform, projectTarget, environment, gitBranch }`。

- [ ] **Step 1: 编写失败的服务端契约测试**

断言：导入存储模块；路径为 `config/build-history.json`；启动时调用 `recoverInterrupted()`；路由存在；构建开始在 spawn 前调用历史 `start`；close 中调用 `finish`；Android/iOS 环境与 appTarget 映射正确；Git 分支失败回退 `(unknown)`。

- [ ] **Step 2: 运行测试并确认失败**

Run: `node --test tests/build-history-server.test.mjs`

Expected: FAIL，提示缺少接口或生命周期调用。

- [ ] **Step 3: 接入存储与恢复**

在服务启动初始化存储并恢复遗留 running。恢复/读取异常只 `console.warn`。新增 GET 路由读取安全快照，不向客户端暴露文件路径。

- [ ] **Step 4: 接入构建开始记录**

在所有请求校验通过、spawn 前读取：

```js
git branch --show-current
```

使用 `platform === "android" ? androidApp : iosApp` 作为 `appTarget`，使用对应 build variant 作为 `environment`。历史写入异常追加 error 日志但继续 spawn。

- [ ] **Step 5: 接入构建完成记录**

在 child close 中，以 `code === 0 ? "success" : "failed"` 更新同一 key；结束时间和耗时由 store 计算。写入失败记录错误，但保留现有成功/失败日志和 `currentRun` 清理顺序。

- [ ] **Step 6: 运行语法、专项和全量测试**

Run: `node --check server.mjs && node --test tests/build-history-server.test.mjs && npm test`

Expected: 全部 PASS。

### Task 3: 项目首页列表与历史状态

**Files:**
- Modify: `public/index.html`
- Modify: `public/styles.css`
- Modify: `public/app.js`
- Modify: `tests/ui-contract.test.mjs`

**Interfaces:**
- Consumes: `/api/build-history` 的 `{ records }`。
- Produces: 项目分组列表、`renderBuildHistory(records)`、`formatBuildHistory(record)`、状态 class `running|success|failed|never|error`。

- [ ] **Step 1: 增加失败的 UI 契约测试**

断言首页不再使用 `.project-grid` 卡片布局；存在 `.project-list`、`.project-list-header`、`.project-row`、`.build-status`、时间 `<time>`；桌面列和 900/640px 断点存在；`app.js` 请求 `/api/build-history` 并具备命名渲染函数。

- [ ] **Step 2: 运行测试并确认失败**

Run: `node --test tests/ui-contract.test.mjs`

Expected: FAIL，提示缺少项目列表或历史渲染。

- [ ] **Step 3: 重构首页结构和样式**

保留 `#projectCards` ID 作为列表容器，但 class 改为 `project-list`。行仍为单一原生 button，不嵌套按钮。桌面使用 CSS Grid 对齐七列；Android/iOS 分组标题跨列；900px 精简列；640px 每个字段通过 `data-label` 呈现纵向标签/值。

- [ ] **Step 4: 加载与合并历史**

项目加载成功后请求 `/api/build-history`。基础行立即显示“从未打包/读取中”，历史到达后按 `app.key` 更新。历史失败只将状态单元格设为“读取失败”，不清空项目和分支。

- [ ] **Step 5: 渲染时间、环境和状态**

- running：时间用 startedAt，环境显示“测试/正式”，蓝色状态。
- success/failed：时间用 finishedAt，显示绿色/红色。
- 无记录：`--`、`--`、“从未打包”。
- 非法记录：显示“读取失败”。

所有动态文本转义；合法时间使用 `<time datetime>`。点击行继续使用现有 Hash 路由。

- [ ] **Step 6: 构建事件与返回首页刷新**

进入或重新渲染首页时刷新历史；构建 SSE 从 running 变为结束、以及 `navigateToProjects()` 成功返回首页后刷新历史。使用 generation token 防止旧历史响应覆盖新项目列表。

- [ ] **Step 7: 运行语法、专项和全量测试**

Run: `node --check public/app.js && node --test tests/ui-contract.test.mjs && npm test`

Expected: 全部 PASS。

### Task 4: 最终兼容与恢复验证

**Files:**
- Verify: `lib/build-history.mjs`
- Verify: `server.mjs`
- Verify: `public/index.html`
- Verify: `public/styles.css`
- Verify: `public/app.js`

- [ ] **Step 1: 执行完整静态验证**

Run:

```bash
node --check lib/build-history.mjs
node --check server.mjs
node --check public/project-routing.js
node --check public/app.js
npm test
```

Expected: 全部退出码 0，失败测试为 0。

- [ ] **Step 2: 验证 DOM 和接口**

运行完整 DOM ID 唯一性脚本；确认 `/api/build-history` 以及原有 `/api/projects`、`/api/build`、Git 和 Events 路径均存在。

- [ ] **Step 3: 验证持久化恢复**

在临时目录使用 store 写入 running → 新建 store → `recoverInterrupted()` → read，确认状态为 failed、结束时间和耗时存在。不得在验证中写真实 `config/build-history.json`。

- [ ] **Step 4: 核对设计覆盖**

逐项核对列表分组、一行一应用、Git 分支、时间、环境、四类状态、跨重启读取、损坏文件降级、应用隔离、移动端布局和现有构建功能。
