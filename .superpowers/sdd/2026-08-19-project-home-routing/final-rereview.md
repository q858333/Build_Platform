# Final fix re-review

## Verdict

**Not Ready**

原 7 项 finding 中，5 项已解决，2 项未完整解决。`npm test` 的 45 项测试及三个 JavaScript 语法检查均通过，但测试仍主要是源码契约与纯函数测试，未覆盖本次复审确认的真实异步顺序和隐藏祖先可见性问题。

## Finding decisions

### 1. 详情页页内导航覆盖项目 Hash — ADDRESSED

- `public/index.html:31-39` 已将详情页品牌和侧栏锚点改为 `button[data-scroll-target]`。
- `public/app.js:886-888` 使用 `scrollIntoView()`，不会写入 `location.hash`。
- 详情区域已不存在 `href="#build-config"` 等页内 Hash。

### 2. 构建刷新恢复、完整身份及 status/SSE/projects 乱序 — NOT_ADDRESSED

已有的有效修复：

- 服务端快照提供 `stateRevision`、`runId`、`projectId`、`projectTarget`、`appTarget`（`server.mjs:280-300`）。
- 构建开始和结束会递增 revision（`server.mjs:549-555,599-607`）。
- projects 后到时能用 `projectId + appTarget` 恢复运行项目 Hash（`public/app.js:490-513`），不再先无条件切首页。
- 低 revision 快照会被拒绝。

但仍有以下发布阻断问题：

1. `shouldApplySnapshot()` 接受 `snapshot.stateRevision >= latestRevision`，因此同一 revision 的旧 HTTP `/api/status` 完整快照仍可在较新的 SSE 增量后写回。构建期间所有日志和蒲公英结果变化都沿用同一 revision；旧完整快照可覆盖较新日志、暂时清掉蒲公英结果。revision 只标记开始/结束，并没有为同一构建内的事件提供顺序。
2. `startBuild()` 的乐观 `render({running:true})` 没有 revision 或“请求提交中”锁。若页面初始化时较早发出的空闲 `/api/status` 在用户点击构建后才返回，它仍会被接受并把 `buildRunning`、返回按钮和配置控件恢复为空闲，直到服务端 SSE 到达。
3. 快照虽然带有 `projectTarget`，前端恢复时只使用 `projectId + appTarget`，从未应用 `snapshot.projectTarget`。刷新正在运行的 iOS 正式包时，`activateBuildApp()` 会按默认 `activeIosBuildVariant = "test"` 选择测试 Scheme；路由能恢复到正确应用，但环境/Scheme 身份没有恢复完整，界面显示与实际运行构建不一致。

因此“status/SSE/projects 任意乱序”和“完整构建身份恢复”尚未真正成立。现有测试仅验证较小 revision 被拒绝，还明确断言相等 revision 可应用，未覆盖上述场景。

### 3. 自定义 iOS Scheme 显式映射及服务端校验持久化 — ADDRESSED

- 新增工程弹窗明确要求选择测试与正式 Scheme，且前端拒绝空值或相同值（`public/app.js:592-601`）。
- 服务端重新检测 Scheme，并通过 `mapIosSchemeVariants()` 验证 Scheme 存在且互不相同，再把 `variant` 持久化（`server.mjs:439-470`、`lib/ios-scheme-mapping.mjs`）。
- 构建端按请求 Scheme 查找目标，并校验 `projectTarget.variant === iosBuildVariant`（`server.mjs:504-513`）。
- 前端选择环境只通过显式 `variant` 匹配；缺失映射时禁用构建。旧配置不会再靠 Scheme 名称猜测。

### 4. 新增工程失败在弹窗中可见 — NOT_ADDRESSED

- 保存失败以及 Scheme 选择错误时，错误节点位于已显示的 `#detectionResult` 内，能够看到。
- 但 `#projectDialogError` 被放在默认 `hidden` 的 `#detectionResult` 内（`public/index.html:245-258`）。首次打开弹窗后，目录根加载失败、进入目录失败或首次工程识别失败时，代码虽然写入 `projectDialogError`，祖先 `#detectionResult` 仍为隐藏状态，所以用户仍看不到错误。
- `aria-live="assertive"` 无法使隐藏祖先内的内容成为可见反馈。错误区应移到 `#detectionResult` 外，或在所有错误路径显示该容器并避免同时暴露无效识别表单。

因此原 finding 仅覆盖了保存阶段，目录读取/识别失败仍未解决。

### 5. Git Pull/切分支跨路由异步写回 — ADDRESSED

- Pull 和切分支均捕获 `{projectId, platform, iosApp, appTarget}`，请求使用捕获的项目身份，响应写回前调用 `isActiveGitRequest()`。
- `gitOperationRunning` 同时锁住返回按钮与 Hash 导航；浏览器前进/后退触发的 Hash 会由 `guardProjectNavigation()` 恢复。
- `finally` 只在请求上下文仍匹配时更新当前页面按钮。

未发现旧项目 Git 响应污染新项目视图的剩余路径。

### 6. 项目卡片分支响应缺少渲染代次 — ADDRESSED

- `renderProjectHome()` 每次增加 `projectCardsGeneration`。
- `loadProjectCardBranch()` 在成功和失败写回前均核对 generation，旧轮次响应不会更新新卡片。

### 7. 蒲公英结果未主动清除 — ADDRESSED

- `snapshot.pgyer?.downloadUrl` 不存在时会隐藏结果，并移除二维码 `src` 和下载链接 `href`（`public/app.js:224-231`）。
- 同 revision 快照乱序仍可能造成结果短暂回退，但其根因归入 finding 2；清理分支本身已经补全。

## Newly observed breakage

未发现独立于上述未解决 finding 的新增 Critical/Important 功能破坏。

需要注意：运行中 iOS 正式包刷新后显示测试环境/测试 Scheme，是 finding 2“完整身份未应用”的直接表现，应按 Critical 修复，而不是仅视为显示瑕疵。

## Verification performed

- `npm test`：45/45 passed。
- `node --check server.mjs`：passed。
- `node --check public/app.js`：passed。
- `node --check public/project-routing.js`：passed。
- 逐路径静态验证：侧栏 Hash、运行恢复、status/SSE revision、iOS Scheme 保存与构建校验、弹窗错误祖先可见性、Git 路由锁、卡片 generation、蒲公英清理。

## Release gate

发布前至少需要：

1. 为同一构建内的快照/日志建立可比较的单调顺序，并保护 `startBuild()` 提交窗口；运行恢复时应用 `projectTarget` 和对应环境。
2. 把新增工程错误区放到始终可见的弹窗区域，覆盖目录加载、目录切换、识别和保存全部失败路径。
3. 增加能模拟 HTTP status、SSE、projects 不同到达顺序，以及隐藏祖先可见性的行为测试。
