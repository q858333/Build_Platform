# Task 4 Independent Review

## Verdict

- Spec: **FAIL**
- Quality: **CHANGES_REQUESTED**

## Findings

### [MAJOR] EventSource 断开会在构建仍运行时解除导航保护

- 位置：`public/app.js:823-832`
- `EventSource` 的 `error` 事件并不代表服务端构建已经结束；浏览器会对临时断线自动重连。但当前处理器固定调用 `render({ running: false, ... })`，因此会把 `buildRunning` 清为 `false`，同时重新启用返回按钮。
- 结果：构建期间只要日志流短暂断开，用户即可通过返回按钮或浏览器后退离开当前项目，违反“正在构建时禁用项目切换和返回”以及 brief 中由构建结束快照清除保护的要求；后续重连前也没有可靠保护。
- 建议：连接错误只追加非阻塞日志，并保留当前 `buildRunning`；仅在明确的构建关闭快照或构建请求失败时解除保护。增加事件级测试，覆盖 `running:true -> EventSource error -> 仍受保护 -> running:false snapshot -> 恢复导航`。

## Spec Checklist

- PASS：`render(snapshot)` 同步 `buildRunning`，并同步返回按钮的 `disabled` 状态（`public/app.js:167-170`）。
- PASS：构建启动在请求发出前立即 `render({ running: true })`（`public/app.js:593-603`）。
- PASS：返回入口和 Hash 路由解析前都调用命名保护函数（`public/app.js:378-392`）。
- PASS：被拒绝的 Hash 会恢复到 `currentProjectHash`；恢复事件因目标相同被放行，不形成无限 `hashchange` 循环（`public/app.js:378-382`）。
- PASS：提示使用本地日志 `构建进行中，无法切换项目`，未使用 `alert` / `confirm`（`public/app.js:381`）。
- FAIL：临时 EventSource 错误会伪造构建结束状态并提前解除保护（`public/app.js:823-832`）。
- PASS：明确的 `running:false` 构建快照会解除保护并恢复返回按钮。
- PASS：保存成功顺序为关闭弹窗、导航首页、无偏好参数重载项目、记录成功（`public/app.js:539-542`）。
- PASS：HTTP/保存失败发生在关闭弹窗前，catch 保留弹窗并记录错误（`public/app.js:526-547`）。
- PASS：保存成功路径不存在旧平台/tab/panel 切换，也未向 `loadProjects` 传旧偏好项目参数。

## Test Evidence and Coverage

- `node --check public/app.js`：PASS。
- `node --test tests/ui-contract.test.mjs`：PASS，22/22。
- `npm test`：PASS，36/36。
- 当前 Task 4 测试均为源码字符串契约，能确认函数和语句存在，但不能验证 Hash 事件重入、浏览器后退及 EventSource 错误下的真实状态迁移；上述 MAJOR 缺陷因此未被捕获。

## Summary

主导航保护、Hash 恢复、新增工程成功/失败路径及旧平台切换清理均符合 brief；但日志连接临时断开会把仍在运行的构建标记为未运行并解除导航保护，因此尚不能通过规格与质量审查。
