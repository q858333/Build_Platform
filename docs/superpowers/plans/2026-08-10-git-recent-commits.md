# Git 快照最近提交 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 Git 快照区域展示当前分支最近两次提交。

**Architecture:** 扩展现有 Git 状态接口返回结构化提交数组，前端沿用 `loadGitStatus()` 渲染列表。使用 Node 内置测试验证提交解析和页面契约，不引入依赖。

**Tech Stack:** Node.js、原生 JavaScript、HTML、CSS、`node:test`

## Global Constraints

- 最多返回两条提交，按 Git 默认的新到旧顺序。
- 提交字段包含短哈希、标题、作者和 ISO 时间。
- Git 日志失败不影响现有状态接口。
- HTML 渲染前必须转义提交文本。
- 当前目录不是 Git 仓库，不执行提交步骤。

---

### Task 1: Git 提交解析与接口

**Files:**
- Modify: `server.mjs`
- Create: `lib/git-commits.mjs`
- Create: `tests/git-commits.test.mjs`

**Interfaces:**
- Produces: `parseRecentCommits(output)` 返回 `{ hash, subject, author, date }[]`。
- API: `GET /api/git/status` 新增 `recentCommits`。

- [ ] 编写解析器测试，覆盖两条提交、空输出和标题特殊字符。
- [ ] 运行 `npm test`，确认因模块缺失而失败。
- [ ] 实现解析器，并在状态接口执行 `git log -2 --format=...`。
- [ ] 运行 `npm test`，确认解析测试通过。

### Task 2: Git 快照列表

**Files:**
- Modify: `public/index.html`
- Modify: `public/styles.css`
- Modify: `public/app.js`
- Modify: `tests/ui-contract.test.mjs`

**Interfaces:**
- Consumes: `body.recentCommits`。
- Produces: `#recentCommits` 列表及空状态。

- [ ] 增加失败的 DOM 和脚本契约测试。
- [ ] 在 Git 快照卡片加入列表容器并编写紧凑提交列表样式。
- [ ] 在 `loadGitStatus()` 中转义并渲染哈希、标题、作者和时间；异常分支清空列表。
- [ ] 运行 `node --check server.mjs && node --check public/app.js && npm test`。

### Task 3: 最终验证

**Files:**
- Verify: `server.mjs`
- Verify: `public/index.html`
- Verify: `public/app.js`

- [ ] 运行完整测试和 DOM ID 唯一性检查。
- [ ] 确认状态接口原有字段与分支切换逻辑未删除。
