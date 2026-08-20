# 移动端打包平台 UI 改版 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将现有移动端打包页面改造成简洁、响应式、保留全部现有功能的构建控制台。

**Architecture:** 保持 `server.mjs` 及全部 API 不变，仅重组静态 HTML、重写 CSS，并在现有 `app.js` 中增加纯前端构建阶段和日志筛选状态。通过 DOM 契约测试确保现有事件依赖的元素 ID 不丢失，并用浏览器级启动检查验证静态资源和 API。

**Tech Stack:** 原生 HTML5、CSS、JavaScript ES Modules、Node.js `node:test`

## Global Constraints

- 保留当前所有 API 地址、请求体和服务端逻辑。
- 保留现有 DOM 元素 ID，避免破坏 `app.js` 中的功能绑定。
- 不引入前端框架、图标库或远程字体。
- 桌面、平板和手机宽度下均不可出现页面级横向溢出。
- 当前目录不是 Git 仓库，因此本计划不执行 Git 提交步骤。

---

### Task 1: 页面结构与 DOM 契约

**Files:**
- Create: `tests/ui-contract.test.mjs`
- Modify: `package.json`
- Modify: `public/index.html`

**Interfaces:**
- Consumes: `app.js` 当前查询的所有元素 ID。
- Produces: `#appSidebar`、`#buildPipeline`、`#autoScrollToggle`、`#errorFilterButton`，以及保留现有 ID 的控制台布局。

- [ ] **Step 1: 编写失败的 DOM 契约测试**

使用 `node:test` 读取 `public/index.html`，断言 `app.js` 使用的既有 ID 仍存在，并断言四个新控件 ID 存在；同时断言没有远程字体、脚本和样式依赖。

- [ ] **Step 2: 运行测试并确认失败**

Run: `node --test tests/ui-contract.test.mjs`

Expected: FAIL，提示 `appSidebar` 或 `buildPipeline` 不存在。

- [ ] **Step 3: 重组 HTML**

将页面改为侧边导航、顶部构建栏、两栏配置区、构建阶段条、整行日志区和发布结果卡。保留 `buildButton`、工程选择、Git、Android/iOS、日志、蒲公英和目录弹窗的所有既有 ID。为纯装饰 SVG 添加 `aria-hidden="true"`，为筛选按钮添加 `aria-pressed`。

- [ ] **Step 4: 增加测试命令并运行测试**

在 `package.json` 增加 `"test": "node --test"`，运行 `npm test`。

Expected: PASS。

### Task 2: 视觉系统与响应式布局

**Files:**
- Modify: `public/styles.css`
- Test: `tests/ui-contract.test.mjs`

**Interfaces:**
- Consumes: Task 1 的语义 class 和页面区域。
- Produces: 1440px 桌面控制台、900px 平板单栏、640px 手机布局及状态颜色类。

- [ ] **Step 1: 扩展失败测试**

在 DOM 契约测试中读取 `styles.css`，断言包含 `@media (max-width: 900px)`、`@media (max-width: 640px)`、`.app-sidebar`、`.pipeline-step`、`.status-badge` 和 `:focus-visible`。

- [ ] **Step 2: 运行测试并确认失败**

Run: `npm test`

Expected: FAIL，提示新样式契约不存在。

- [ ] **Step 3: 重写 CSS**

建立中性色变量、语义状态色、12px 卡片、紧凑表单、固定桌面侧栏、深色日志终端和弹窗样式。900px 下取消固定侧栏并改为顶部导航；640px 下所有两栏表单变为单栏、主按钮占满宽度、二维码卡纵向排列。

- [ ] **Step 4: 运行测试**

Run: `npm test`

Expected: PASS。

### Task 3: 构建阶段与日志工具

**Files:**
- Modify: `public/app.js`
- Test: `tests/ui-contract.test.mjs`

**Interfaces:**
- Consumes: 服务端 snapshot `{ running, startedAt, command, logs, pgyer }`。
- Produces: `deriveBuildPhase(logs, running)` 返回 `idle|prepare|dependencies|compile|export|upload|success|failed`；日志支持自动滚动和仅看错误。

- [ ] **Step 1: 增加失败的脚本契约测试**

断言 `app.js` 包含 `deriveBuildPhase`、`renderPipeline`、`autoScrollEnabled` 和 `errorFilterEnabled`，并监听两个新控件。

- [ ] **Step 2: 运行测试并确认失败**

Run: `npm test`

Expected: FAIL，提示构建阶段或日志筛选函数不存在。

- [ ] **Step 3: 实现阶段推导与渲染**

从日志关键词识别依赖安装、编译归档、导出和上传；存在 error/失败结束日志时标记失败，存在打包成功日志时标记成功。未知日志在运行中至少显示“准备/构建中”，推导逻辑不得影响请求与服务端状态。

- [ ] **Step 4: 实现日志工具**

自动滚动默认开启；关闭后增量日志不改变滚动位置。“仅看错误”过滤 `stderr` 和 `error` 类型，按钮同步 `aria-pressed`。清空显示保持现有语义。

- [ ] **Step 5: 运行测试**

Run: `npm test`

Expected: PASS。

### Task 4: 启动与兼容验证

**Files:**
- Verify: `server.mjs`
- Verify: `public/index.html`
- Verify: `public/styles.css`
- Verify: `public/app.js`

**Interfaces:**
- Consumes: 完成后的静态页面和现有 API。
- Produces: 可通过局域网地址访问的构建控制台。

- [ ] **Step 1: 执行静态检查**

Run: `node --check server.mjs && node --check public/app.js && npm test`

Expected: 全部退出码为 0。

- [ ] **Step 2: 启动隔离端口**

Run: `PORT=4174 node server.mjs`

Expected: 输出构建控制台地址且进程持续运行。如果服务不支持 `PORT`，先读取服务端端口配置并使用其支持的非冲突配置方式。

- [ ] **Step 3: 验证资源与 API**

Run: `curl -fsS http://127.0.0.1:4174/ >/dev/null && curl -fsS http://127.0.0.1:4174/styles.css >/dev/null && curl -fsS http://127.0.0.1:4174/api/status >/dev/null && curl -fsS http://127.0.0.1:4174/api/projects >/dev/null`

Expected: 所有请求成功，且不触发真实构建。

- [ ] **Step 4: 检查改动范围**

确认只修改计划列出的前端、测试、包配置和文档文件，未修改构建脚本、蒲公英上传脚本、工程配置及服务端 API。
