# Final full-function review

## Verdict

**Not Ready**

静态契约和既有测试覆盖了主要源码形状，但当前实现仍有会在普通浏览器操作中触发的路由破坏，以及会令“构建中不得离开”失效的启动/异步竞态。以下结论基于设计、实施计划、SDD 台账及前后端完整源码审查；按要求未重跑台账中已报告通过的测试。

## Critical

### 1. 详情页的页内导航会覆盖项目路由，立即把用户送回项目首页

- 文件：`public/index.html:31-39`
- 关联：`public/app.js:391-408`

详情页品牌和三个侧栏链接使用 `href="#build-config"`、`href="#buildPipeline"`、`href="#build-logs"`、`href="#project-config"`。本应用以整个 `location.hash` 作为路由；点击任一链接都会触发 `hashchange`，而 `parseProjectHash()` 只接受 `#/projects` 或 `#/project/...`。因此这些正常的详情页导航被判定为无效路由，随后执行 `navigateToProjects()`，显示“项目不存在或已被移除”。

这是无需异常环境即可复现的核心交互损坏。应避免用顶层 Hash 做页内锚点（例如改成按钮配合 `scrollIntoView()`），或让路由格式显式承载详情锚点且解析器保留项目身份。

### 2. 已有构建的刷新恢复与构建保护不成立，且可能丢失原项目 Hash

- 文件：`public/app.js:312-315, 378-408, 458-468, 819-847`
- 接口根因：`server.mjs:278-294, 531-532`

启动时 `/api/status`、SSE 和 `/api/projects` 并发。若状态先报告 `running: true`，此时 `currentProjectHash` 仍是空字符串；随后 `loadProjects()` 先无条件调用 `renderProjectHome()`（隐藏详情且清空 `activeProject`），再调用 `renderRoute()`。守卫会把地址恢复为 `currentProjectHash`，即空 Hash，从而丢失刷新前的有效项目路由，且无法进入正在构建的详情。

反过来，若项目先激活而一个较早发出的 `/api/status` 空闲响应晚到，它会把刚由 SSE 或 `startBuild()` 设置的 `buildRunning` 重置为 `false`，重新启用返回和配置控件；服务端虽然仍拒绝 Git/build 冲突，但前端“构建中不得离开当前项目”的保证已被破坏。

服务端快照虽包含 `platform` 和 `projectId`，却不包含 `projectTarget`/`iosApp`，前端也没有用快照身份恢复 `currentProjectHash`，所以刷新时无法可靠确定 Android 的具体卡片或 iOS 应用目标。需要为状态响应加单调版本/runId 顺序保护，并在快照中保留完整构建身份；项目加载完成后先恢复该构建路由，再应用导航守卫。`loadProjects()` 也不应在解析当前路由前无条件切首页。

## Important

### 3. 新增 iOS 工程的“测试/正式” Scheme 映射靠名称包含 `test` 猜测，两个环境可能落到同一 Scheme

- 文件：`public/app.js:361-368, 565-570`
- 关联接口：`server.mjs:173-181, 200-214, 492, 551-552`

检测接口仅返回按字母排序的共享 Scheme，没有环境元数据。前端把 ID 含 `test` 的 Scheme 当测试，其余当正式。常见的 `Dev`/`Release`、`Debug`/`AppStore` 等命名不会满足此规则：测试环境会 fallback 到第一个 Scheme，而正式环境也可能选中同一个第一个非-test Scheme。服务端会忠实执行这个错误的 `projectTarget`，因此界面选择与实际打包 Scheme 不一致。

保存 iOS 工程时应持久化明确的测试/正式 Scheme 映射，或在无法无歧义推断时要求用户选择；不能静默 fallback。

### 4. 新增工程流程失败信息对首页用户不可见

- 文件：`public/app.js:740-758`
- 文件：`public/app.js:526-545`

目录加载/识别/保存失败都仅调用 `addLocalLog()`。日志位于被隐藏的 `#buildDetailView`，而新增工程弹窗从项目首页打开；保存失败虽正确保留弹窗，但弹窗内没有 `role="alert"` 或可见错误区域，用户只看到按钮恢复，无法知道失败原因。设计要求新增工程失败写入“日志/页面提示”，但在当前两级视图下日志不是可见反馈。

应在 dialog 内提供可聚焦或 `aria-live` 的错误提示，并在重试/成功时清除。

### 5. Git Pull/分支操作存在跨路由异步写回，能污染新项目 UI

- 文件：`public/app.js:699-726, 763-782`

`loadGitStatus()` 有请求上下文校验，但 `switchBranch()` 和 `pullGitAndRefresh()` 没有。操作等待期间构建未运行，用户可以用浏览器后退/前进或返回按钮切换项目；旧请求返回后会写日志、清空分支输入、重新加载“当前”项目 Git 状态，并在 `finally` 中直接改按钮状态。结果是操作实际作用于旧项目，反馈却呈现在新项目详情，且可能覆盖新项目按钮状态。

应在操作开始时捕获 `{projectId, platform, iosApp}`，请求体使用该快照，完成时仅在上下文仍匹配时更新当前页面；操作期间也宜禁用项目导航或明确显示后台操作归属。

## Minor

### 6. 项目卡片分支请求缺少渲染代次，重载后旧响应可能覆盖新列表

- 文件：`public/app.js:295-309, 323-334, 458-468`

`loadProjectCardBranch()` 只按 `project.id` 查当前 DOM。连续重载项目时，上一轮慢响应仍可更新新一轮同 ID 卡片，短暂或持续显示过期分支/失败状态。加入项目列表 generation token 或 AbortController 可消除该竞态。

### 7. 蒲公英结果在非运行且无结果的快照中不会主动清除

- 文件：`public/app.js:210-219`

仅在 `snapshot.running` 且无 `pgyer` 时隐藏旧结果。若服务端在空闲状态清空结果（例如未来增加清理接口或状态重置），前端仍保留旧下载链接与二维码。建议 `snapshot.pgyer?.downloadUrl` 不存在时始终清空 UI；如果产品意图保留最后一次结果，应由接口明确返回它。

## Coverage assessment

- `project-routing.js` 的 Android 展开、内置 iOS 推断及 URI 编解码逻辑与现有接口基本一致。
- 构建请求体字段与 `server.mjs` 当前解析兼容；Git status/pull/switch、SSE、日志和 Pgyer 字段名也保持兼容。
- 响应式断点和原生按钮卡片具备基本键盘可达性。
- 当前测试主要是纯函数和源码正则契约，无法捕获上述真实 `hashchange`、并发 fetch/SSE 顺序、跨路由异步写回及可见错误反馈问题。至少应补浏览器级测试覆盖：侧栏页内导航、运行中刷新、前进/后退保护、status/SSE 乱序、Git 操作中切路由、以及新增工程失败提示。

## Release gate

修复 Critical 1–2 并为其增加浏览器行为测试前，不建议发布。Important 3 涉及实际构建目标错误，也应作为发布阻断处理；Important 4–5 至少应在交付前修正或明确降级范围。
