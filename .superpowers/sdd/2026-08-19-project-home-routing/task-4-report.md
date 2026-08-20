# Task 4 Report: 构建中导航保护与新增工程闭环

## Status

完成。构建快照现在同步导航保护状态并禁用返回按钮；返回操作和所有 Hash 路由变更都会先经过命名保护函数。构建中离开会恢复当前详情 Hash、写入非阻塞中文日志，并通过允许恢复后的当前 Hash 避免 `hashchange` 无限循环。新增工程成功后关闭弹窗、导航首页、无偏好参数重载项目，再记录成功；失败路径保留弹窗。

## Files

- `public/app.js`
- `tests/ui-contract.test.mjs`
- `.superpowers/sdd/2026-08-19-project-home-routing/task-4-report.md`

## Red / Green Evidence

- RED: `node --test tests/ui-contract.test.mjs` — 22 项中 18 通过、4 失败；失败分别对应缺少 `buildRunning` 同步、命名导航保护、返回/路由保护调用和新增工程成功顺序。
- GREEN: `node --test tests/ui-contract.test.mjs` — 22/22 通过。
- Final: `node --check public/app.js && node --test tests/ui-contract.test.mjs && npm test` — 退出码 0；目标测试 22/22，完整测试 36/36。

## Self-review

- `render()` 开头用 `Boolean(snapshot.running)` 同步单一保护状态，并同步返回按钮 disabled 状态；构建开始的即时 render 会立即生效，结束快照会清除。
- `renderRoute()` 在任何空 Hash 规范化或解析前执行保护；恢复到 `currentProjectHash` 后的下一次事件因目标相同直接通过，避免循环。
- 未使用 `alert` / `confirm`；提示复用 `addLocalLog()`。
- 保存成功路径已删除平台标签/面板切换及 `loadProjects(body.project.id)`；失败 catch 不关闭弹窗，并保留原错误日志。
- 未改动 brief 之外的生产或测试文件，未引入依赖、框架或提交。

## Concerns

- 导航保护由源码/DOM 契约覆盖，未新增真实浏览器事件级测试；实现依赖浏览器在设置相同 Hash 时不重复触发变更，以及恢复 Hash 后事件目标等于 `currentProjectHash` 的显式放行。

## 修复轮 1：EventSource 断线保持构建状态

### Status

已修复独立审查的 MAJOR finding。EventSource `error` 仍追加断线错误日志，但重新渲染时传入最后已知的 `buildRunning`，不再将临时连接错误伪装为构建结束。构建状态仍只由 status/SSE 快照、`startBuild()`，以及明确的构建请求失败改变。

### TDD Evidence

- RED: `node --test tests/ui-contract.test.mjs` — 23 项中 22 通过、1 失败；新增契约捕获到 EventSource error 使用 `running:false`。
- GREEN: `node --test tests/ui-contract.test.mjs` — 23/23 通过。

### Self-review

- 生产改动仅把 EventSource error 的 `running:false` 改为 `running:buildRunning`。
- 断线日志继续追加到 `visibleLogs`，无阻塞提示或额外状态来源。
- 构建 HTTP 失败和 status 获取失败仍明确渲染 `running:false`；SSE message 仍透传服务端快照。

### Concerns

- 新增覆盖仍是源码契约，并非真实 EventSource/DOM 状态迁移集成测试；它直接约束了本次回归的错误参数和日志追加行为。
