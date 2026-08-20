# Git 最近提交气泡 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 Git 最近提交从常驻列表改为刷新按钮上的三条提交气泡。

**Architecture:** 保留现有 Git 状态接口和提交渲染函数，把返回上限调整为三条；HTML 将列表移动到刷新按钮的 popover 容器，CSS 负责 hover/focus，JavaScript 补充触屏打开和外部关闭。

**Tech Stack:** Node.js、原生 HTML/CSS/JavaScript、`node:test`

## Global Constraints

- 点击刷新按钮仍调用 `loadGitStatus()`。
- 气泡支持鼠标、键盘和触屏。
- 所有提交文本继续通过 `escapeHtml()`。
- 当前目录不是 Git 仓库，不执行 Git 提交。

---

### Task 1: 三条提交数据

- [ ] 修改解析测试，期望保留三条提交并先确认失败。
- [ ] 将解析上限和 `git log` 数量改为三，运行测试确认通过。

### Task 2: 刷新按钮气泡

- [ ] 修改 UI 契约测试，要求 `#gitCommitPopover`、popover CSS 和点击状态逻辑，并确认失败。
- [ ] 将最近提交列表移动到刷新按钮定位容器，删除常驻标题区块。
- [ ] 编写 hover、focus-within、`.open` 和响应式气泡样式。
- [ ] 添加触屏点击打开、外部点击关闭，同时保留刷新调用。

### Task 3: 验证

- [ ] 运行 Node 语法检查、完整测试和 DOM ID 唯一性检查。
- [ ] 确认 Git 状态接口旧字段和刷新事件仍存在。
