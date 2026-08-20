# Task 3 Report: 项目首页路由与详情激活

## Status

完成。

## Files

- `public/app.js`
- `tests/ui-contract.test.mjs`

## Red / Green Evidence

- Red: 扩展 `tests/ui-contract.test.mjs` 后运行 `node --test tests/ui-contract.test.mjs`，新增 4 项契约全部失败（总计 17 项：13 pass / 4 fail），分别缺少路由导入与入口、卡片 Hash 导航、Hash/返回/无效路由处理，以及仍存在平台/项目切换监听器。
- Green: `node --check public/app.js` 通过。
- Green: `node --test tests/ui-contract.test.mjs`，17/17 通过。
- Green: `npm test`，31/31 通过。

## Self-review

- `loadProjects()` 维护 `projects` 与 `buildApps`，覆盖加载、空、失败、重试状态；先渲染卡片再解析当前 Hash，不再自动选择首个工程。
- 每个应用使用原生 `.project-card` 按钮并携带项目/应用目标数据；按唯一项目异步获取 Git 分支，失败仅更新卡片文本，不调用会污染详情状态的 `loadGitStatus()`。
- 空 Hash、首页、有效详情和无效详情均由 `renderRoute()` 处理；有效详情保存 `currentProjectHash`，无效目标回首页并显示一次提示。
- Android 激活固定模块并保留环境；iOS 激活路由应用身份，并按当前环境选择测试/正式 Scheme 后回退首项；详情状态设置完成后才读取 Git。
- 删除平台、项目和目标切换监听器；保留环境选择、构建请求、Git、日志、目录弹窗、Pgyer、初始状态与 EventSource 逻辑。
- 未实现 Task 4 的新增工程后导航和构建中返回保护。

## Concerns

- 当前测试以静态 DOM/源码契约和纯函数测试为主，未在真实浏览器中端到端验证 History 前进/后退与异步分支请求竞态。
- 工作区未暴露可用 Git repository 元数据，因此无法使用 `git diff --check`；语法检查及完整测试均已通过。

## 修复轮 1：详情 Git 跨路由异步回写竞态

### Status

完成。

### Files

- `public/app.js`
- `tests/ui-contract.test.mjs`
- `.superpowers/sdd/2026-08-19-project-home-routing/task-3-report.md`

### Red / Green Evidence

- Red: 新增“Git 状态响应只写回发起请求时对应的有效项目”契约后运行 `node --test tests/ui-contract.test.mjs`，17 pass / 1 fail；失败明确显示 `loadGitStatus()` 未捕获请求项目上下文且响应前没有有效性保护。
- Green: 加入 `{ projectId, platform, iosApp }` 请求快照以及成功、失败、finally 三条路径的一致性校验后，定向测试 18/18 通过。
- Green: `node --check public/app.js` 通过。
- Green: `npm test` 通过（见本轮最终验证输出）。

### Self-review

- `loadGitStatus()` 的 URL 参数与后续写回校验使用同一份请求快照，避免请求期间全局激活项目变化造成上下文错配。
- 旧项目响应在解析后立即退出；网络/解析失败也在错误 UI 和日志写入前退出；finally 不会让旧请求修改刷新按钮状态。
- 普通调用无需新增参数，现有刷新、切分支与 Pull 后刷新调用保持不变。

### Concerns

- 回归测试通过源码契约约束所有写回路径的守卫位置；当前项目没有浏览器 DOM 测试环境，因此未增加真实浏览器可控 Promise 顺序的端到端测试。
