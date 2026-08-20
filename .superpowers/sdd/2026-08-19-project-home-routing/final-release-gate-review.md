# Final release gate review

## Verdict

**Ready**

本轮按最终发布门禁只读复核当前实现，并重跑全量测试与 JavaScript 语法检查。`final-rereview.md` 仅余的两项发布阻断问题均已完整解决；此前已解决的五项未发现回归。

## Critical

无。

### A. 快照顺序、提交窗口与运行身份恢复 — ADDRESSED

- `server.mjs` 的 `snapshot()` 每次生成状态（HTTP 状态、SSE 初始状态、日志增量）都会分配 `sequence: ++snapshotSequence`，同一构建内也具有严格单调顺序，不再只依赖开始/结束时变化的 `stateRevision`。
- `public/project-routing.js` 的 `shouldApplySnapshot()` 仅接受 `snapshot.sequence > latestSnapshotSequence`；相等和更旧序列均被拒绝。对应纯函数测试覆盖 `4 / 5 / 6` 相对最新序列 `5` 的拒绝/接受结果。
- `public/app.js` 在应用服务端快照前执行上述严格序列检查。日志批处理保留最新增量快照的序列；若更高序列完整快照已先应用，迟到的增量批次会被拒绝。
- `startBuild()` 在发送 POST 前设置 `buildSubmissionPending = true` 并乐观进入运行状态。提交窗口内迟到的 `running: false` 服务端快照只更新顺序基线后立即返回，不会改写 `buildRunning`、返回按钮或配置控件；只有运行快照到达，或 POST 明确失败/抛错，才解除 pending。
- 服务端快照包含 `projectId`、`projectTarget`、`appTarget`。项目列表加载后优先恢复运行项目 Hash；`activateBuildApp(..., runningSnapshot)` 通过 `resolveRunningBuildIdentity()` 使用精确 `projectTarget`：iOS 由目标的显式 `variant` 恢复正式/测试环境及 Scheme，Android 恢复具体学生/老师目标。

### B. 新增工程弹窗错误可见性 — ADDRESSED

- `#projectDialogError` 位于 `#detectionResult` 之前，不在任何默认 `hidden` 的识别结果祖先内，并带有 `aria-live="assertive"`。
- 首次目录根加载、进入子目录、返回上级目录、首次工程识别、Scheme 校验及保存失败均调用 `setProjectDialogError()`；其中首次打开目录与识别异常也会得到明确前缀信息。
- 重试、成功路径或选择变化会清理旧错误；错误显示不依赖识别表单是否可见。

## Important

无。

## Minor

无发布阻断项。

当前测试仍以纯函数和源码/DOM 契约为主，未引入真实浏览器的 fetch/SSE 时序端到端测试。这是测试深度限制，不构成当前实现的已知功能缺陷；本轮已结合具体异步控制流逐路径静态复核。

## Previous findings regression check

1. 详情页导航仍使用 `button[data-scroll-target]` 与 `scrollIntoView()`，未恢复会破坏 Hash 路由的页内链接。
2. 自定义 iOS 工程仍要求并持久化两个存在且不同的显式 Scheme `variant`；构建端仍校验所选 Scheme 与环境一致。
3. Git Pull/切分支仍捕获完整请求上下文，以 `gitOperationRunning` 锁导航，并只向仍匹配的项目写回结果。
4. 项目卡片分支读取仍使用 `projectCardsGeneration` 拒绝上一渲染代次的响应。
5. 无蒲公英下载地址的快照仍会隐藏结果并清除二维码 `src` 与下载链接 `href`。

## Verification

- `npm test`：48/48 passed。
- `node --check server.mjs`：passed。
- `node --check public/app.js`：passed。
- `node --check public/project-routing.js`：passed。
- 定向静态复核：服务端所有快照生成入口、客户端 HTTP/SSE 应用顺序、日志批处理、构建 POST 提交窗口、projects/status/SSE 到达顺序、iOS 正式与 Android 目标恢复、弹窗全部错误入口，以及此前五项修复路径。

## Release gate

当前版本通过发布门禁，可以进入发布/交付流程。
