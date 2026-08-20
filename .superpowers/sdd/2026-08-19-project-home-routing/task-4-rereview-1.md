# Task 4 修复轮 1 复审

## Verdict

**ADDRESSED**

## 原 MAJOR 裁决

EventSource `error` 处理器现在调用：

```js
render({ running: buildRunning, command: scriptPath.textContent, logs: visibleLogs });
```

它会追加“日志连接已断开”错误日志，但把最后已知的 `buildRunning` 状态原样交给 `render()`。当构建仍在运行时，`render()` 因而继续保持 `buildRunning === true`，并保持 `backToProjectsButton.disabled === true`；返回入口和 Hash 路由仍由 `guardProjectNavigation()` 拒绝并恢复当前项目 Hash。临时 EventSource 断线不再错误启用返回或允许离开。

明确的后续 `running:false` status/SSE 快照仍会通过 `render()` 清除保护并恢复导航，符合原要求。

## 回归检查

本轮生产修复仅将 error 分支的 `running:false` 改为 `running:buildRunning`，未发现由该修复引入的 Critical 或 Important 问题。

新增测试直接约束 error 分支追加断线日志、使用 `buildRunning` 且不包含 `running:false`。它仍属于源码契约测试，并非真实 EventSource/DOM 事件级测试，但实现的状态传递路径清晰，足以确认原 MAJOR 已修复。

## Verification

- `node --check public/app.js`：PASS
- `node --test tests/ui-contract.test.mjs`：PASS，23/23
- `npm test`：PASS，37/37

