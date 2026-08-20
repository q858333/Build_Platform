# 项目首页与打包页路由 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将当前单页构建控制台改为可打包应用首页，并通过 Hash 路由进入固定项目的专属打包页。

**Architecture:** 新建无 DOM 依赖的路由与应用卡片模型模块，由 `app.js` 加载项目后驱动 `#projectHomeView` 和 `#buildDetailView`。服务端接口和构建请求体保持不变，现有构建控件 ID 保留，项目与应用目标由路由固定。

**Tech Stack:** 原生 HTML/CSS/JavaScript ES Modules、Node.js `node:test`

**Spec:** `docs/superpowers/specs/2026-08-19-project-home-routing-design.md`

## Global Constraints

- 使用 `/#/projects` 和 `/#/project/{projectId}/{appTarget}`，不新增服务端页面路由。
- Android 每个 Application 目标一张卡片；iOS 每个应用工程一张卡片，测试/正式 Scheme 不拆卡片。
- 打包页不可直接切换其他项目，必须返回项目首页。
- 页面刷新和浏览器前进、后退必须恢复正确视图。
- 构建中不得离开当前项目。
- 保留现有构建、Git、Pull Rebase、分支、日志、蒲公英接口和控件 ID。
- 不引入前端框架、远程字体或图标依赖。
- 当前目录不是 Git 仓库，因此不执行提交步骤。

---

### Task 1: 路由与应用卡片模型

**Files:**
- Create: `public/project-routing.js`
- Create: `tests/project-routing.test.mjs`

**Interfaces:**
- Consumes: `/api/projects` 返回的 `Project[]`，其中项目含 `id`、`name`、`platform`、`path`、`targets`。
- Produces: `expandBuildApps(projects): BuildApp[]`、`buildProjectHash(projectId, appTarget): string`、`parseProjectHash(hash): Route`、`resolveBuildApp(apps, route): BuildApp|null`。
- `BuildApp` 字段固定为 `{ key, projectId, platform, appTarget, name, projectName, path, targetSummary }`。

- [ ] **Step 1: 编写失败的模型测试**

覆盖以下断言：Android 的 `student/teacher` 展开为两张卡；iOS 学生和老师内置工程各生成一张卡；Hash 对空格和中文 ID 可往返；无效 Hash 返回 `{ view: "invalid" }`；不存在的项目解析为 `null`。

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test tests/project-routing.test.mjs`

Expected: FAIL，提示 `project-routing.js` 或导出函数不存在。

- [ ] **Step 3: 实现纯函数模块**

Android 名称使用 `${project.name} · ${target.label}`；iOS `appTarget` 根据项目名称和路径中的 `teacher` 推断为 `teacher`，否则内置学生工程为 `student`，其余为 `app`。iOS `targetSummary` 拼接目标标签，路由字段使用 `encodeURIComponent/decodeURIComponent`。

- [ ] **Step 4: 运行模型测试**

Run: `node --test tests/project-routing.test.mjs`

Expected: PASS。

### Task 2: 两级页面结构与视觉

**Files:**
- Modify: `public/index.html`
- Modify: `public/styles.css`
- Modify: `tests/ui-contract.test.mjs`

**Interfaces:**
- Consumes: Task 1 生成的应用卡片数据。
- Produces: `#projectHomeView`、`#projectCards`、`#projectHomeMessage`、`#retryProjectsButton`、`#buildDetailView`、`#backToProjectsButton`、`#detailProjectName`、`#detailPlatformBadge`。

- [ ] **Step 1: 增加失败的 DOM 契约测试**

断言两个顶层视图和首页/详情控件 ID 存在；`#projectHomeView` 在 `#buildDetailView` 之前；现有 50 个交互 ID 仍存在且唯一。

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test tests/ui-contract.test.mjs`

Expected: FAIL，提示缺少 `projectHomeView`。

- [ ] **Step 3: 重组 HTML**

添加项目首页头部、响应式卡片容器、加载/错误状态和新增工程按钮。将当前控制台整体放入隐藏的 `#buildDetailView`，详情顶部加入返回按钮与固定项目摘要。保留 `projectSelect`、`projectTargetSelect` 和平台标签作为隐藏兼容控件，避免破坏现有事件初始化。

- [ ] **Step 4: 添加页面样式**

新增 `.view[hidden]`、`.project-grid`、`.project-card`、`.project-card-platform`、`.detail-breadcrumb`、`.detail-project-heading` 和空/错状态样式；900px 两列、640px 单列。卡片使用原生 `button`，提供 hover 和 `:focus-visible`。

- [ ] **Step 5: 运行 DOM 契约测试**

Run: `node --test tests/ui-contract.test.mjs`

Expected: PASS。

### Task 3: 项目首页路由与详情激活

**Files:**
- Modify: `public/app.js`
- Modify: `tests/ui-contract.test.mjs`

**Interfaces:**
- Consumes: Task 1 的 `expandBuildApps()`、`buildProjectHash()`、`parseProjectHash()`、`resolveBuildApp()`。
- Produces: `renderProjectHome()`、`activateBuildApp(buildApp)`、`renderRoute()`、`navigateToProjects()`。

- [ ] **Step 1: 增加失败的脚本契约测试**

断言 `app.js` 导入四个路由函数，监听 `hashchange`，项目卡点击设置 Hash，返回按钮调用 `navigateToProjects()`，无效项目写入首页提示。

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test tests/ui-contract.test.mjs`

Expected: FAIL，提示缺少 `renderRoute` 或 `hashchange`。

- [ ] **Step 3: 实现首页卡片渲染**

`loadProjects()` 成功后生成 `buildApps` 并渲染按钮卡片。每张卡显示平台、应用名、工程路径、目标摘要和 `data-project-id/data-app-target`；点击后设置 `location.hash = buildProjectHash(...)`。项目接口失败显示重试按钮，空列表显示“暂无可打包项目”。

- [ ] **Step 4: 实现详情激活**

`activateBuildApp()` 设置 `activePlatform`、`activeProject`、Android 的 `activeAndroidApp/activeProjectTarget` 或 iOS 的 `activeIosApp`，同步环境对应 Scheme，更新固定项目标题后调用 `loadGitStatus()`。详情页不允许通过下拉框或平台 Tab 切换项目。

- [ ] **Step 5: 实现 Hash 路由**

启动和 `hashchange` 时执行 `renderRoute()`；空 Hash 规范化为 `#/projects`；有效项目显示详情；无效项目返回首页并设置一次性错误。浏览器刷新使用已加载的 `projects/buildApps` 恢复项目。

- [ ] **Step 6: 运行语法和契约测试**

Run: `node --check public/app.js && npm test`

Expected: PASS。

### Task 4: 构建中导航保护与新增工程闭环

**Files:**
- Modify: `public/app.js`
- Modify: `tests/ui-contract.test.mjs`

**Interfaces:**
- Consumes: 当前 snapshot 的 `running` 状态和 `saveDetectedProject()` 结果。
- Produces: `buildRunning: boolean`、`guardProjectNavigation(targetHash): boolean`。

- [ ] **Step 1: 增加失败的导航保护测试契约**

断言 `render(snapshot)` 同步 `buildRunning`；返回按钮在运行时禁用；`hashchange` 尝试离开时恢复 `activeProjectHash`；新增工程成功后刷新 `buildApps` 并导航项目首页。

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test tests/ui-contract.test.mjs`

Expected: FAIL，提示缺少 `guardProjectNavigation` 或 `activeProjectHash`。

- [ ] **Step 3: 实现构建中保护**

在 `render(snapshot)` 更新 `buildRunning` 和返回按钮。返回点击与 `hashchange` 均调用守卫；运行中离开时恢复当前 Hash，并用页面消息/日志提示“构建进行中，无法切换项目”，不使用阻塞式确认框。

- [ ] **Step 4: 完成新增工程闭环**

将“新增工程”按钮放在首页；保存后调用 `loadProjects()` 重建卡片，关闭弹窗并停留 `#/projects`。详情页不展示新增工程入口。

- [ ] **Step 5: 运行完整测试**

Run: `npm test`

Expected: PASS。

### Task 5: 最终兼容验证

**Files:**
- Verify: `public/project-routing.js`
- Verify: `public/index.html`
- Verify: `public/styles.css`
- Verify: `public/app.js`
- Verify: `server.mjs`

- [ ] **Step 1: 执行完整静态验证**

Run: `node --check server.mjs && node --check public/project-routing.js && node --check public/app.js && npm test`

Expected: 全部退出码为 0，测试失败数为 0。

- [ ] **Step 2: 验证 DOM 与接口契约**

检查 DOM ID 无重复；确认 `/api/projects`、`/api/build`、`/api/git/status`、`/api/git/pull`、`/api/git/switch` 和 `/api/events` 调用仍存在。

- [ ] **Step 3: 验证设计覆盖**

逐项核对：四个内置应用卡片、Hash 恢复、固定项目详情、环境选择、Git 快照、构建保护、新增工程、响应式布局和无效路由均有测试或静态契约证据。
