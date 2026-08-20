# 最终综合复核

## 结论

**READY**

未发现阻塞发布的 Critical、Major 或 Minor 问题。本次实现满足设计与 Task 1–4 的功能、持久化、时序、响应式和兼容性要求。

## 问题分级

- Critical：0
- Major：0
- Minor：0
- 非代码限制：1（浏览器像素级验收未执行；当前沙箱禁止监听 `0.0.0.0:4173`，报 `EPERM`，不判为实现缺陷）

## 复核范围

已完整阅读并交叉核对：

- `docs/superpowers/specs/2026-08-20-project-list-build-history-design.md`
- `docs/superpowers/plans/2026-08-20-project-list-build-history.md`
- Task 1–3 的 brief、report、review 与 `progress.md`
- 本次实现与测试文件：`lib/build-history.mjs`、`server.mjs`、`public/index.html`、`public/styles.css`、`public/app.js`、`public/project-routing.js`、`tests/build-history.test.mjs`、`tests/build-history-server.test.mjs`、`tests/ui-contract.test.mjs`、`package.json`

项目目录自身不是 Git 仓库，因此无法通过 Git 基线枚举差异；本结论以计划列出的变更文件、SDD 报告和当前文件全文为审查范围。

## Task 4 新鲜验证证据

以下命令在最终复核中重新执行，均退出码 0：

```text
node --check lib/build-history.mjs
node --check server.mjs
node --check public/project-routing.js
node --check public/app.js
npm test
```

`npm test` 结果：79 tests，79 passed，0 failed，0 skipped/cancelled/todo。

独立 DOM ID 全量扫描结果：63 个 ID、63 个唯一值、重复 0。

接口兼容扫描确认以下路径仍存在并与前端调用对应：`/api/projects`、`/api/build`、`/api/status`、`/api/events`、`/api/git/status`、`/api/git/switch`、`/api/git/pull`，以及新增 `/api/build-history`；项目识别/保存路径也保留。

临时目录恢复探针（未写真实 `config/build-history.json`）结果：先写入 `running`，新建 store 后执行 `recoverInterrupted()`，读回为 `failed`；`startedAt=2026-08-20T10:00:00.000Z`、`finishedAt=2026-08-20T10:08:30.000Z`、`durationMs=510000`；文件权限 `0600`；目录仅有最终 JSON，无临时文件残留。

## 逐项设计核对

### 列表、字段、状态与响应式

- `expandBuildApps()` 保持 `/api/projects` 及目标原顺序，每个 BuildApp 生成恰好一个 `.project-row`；按 Android、iOS 分组。
- 桌面七列齐全：平台、项目/应用、Git 分支、上次打包时间、环境、状态、操作。
- 每行是单一原生 `<button>`，无嵌套按钮，天然支持 Tab、Enter、Space；整行继续通过现有 Hash 路由进入应用打包页。
- running/success/failed/never/error 的文本与颜色 class 均明确；running 使用 `startedAt`，终态使用 `finishedAt`；合法时间输出 `<time datetime>`；环境映射为测试/正式。
- 动态字段使用 HTML 转义或 `textContent`，非法时间、状态、环境显示“读取失败”。
- 900px 隐藏次要环境列，640px 改为单列标签/值信息块且恢复环境字段，不依赖页面级横向滚动。
- 加载、空项目、错误、重试和新增工程入口保持。

### 持久化、恢复、损坏降级与隔离

- 文件固定为 `config/build-history.json`，文档版本为 1；同目录 UUID 临时文件以 `wx`/`0600` 创建并原子 rename，异常只清理自身临时文件。
- 文件不存在返回空历史；坏 JSON/非法文档降级为空并告警；非法单条记录被过滤且不影响合法记录。
- `${projectId}:${appTarget}` 键和读改写流程保持应用隔离；测试覆盖不同 appTarget 跨写入和重启读取不互相覆盖。
- `start()` 写 running；`finish()` 仅接受 success/failed、保留开始时间并计算非负耗时；启动恢复将遗留 running 转 failed。
- 服务端所有历史操作经同一 FIFO 队列串行化；恢复虽不阻塞 listen，但后续 GET/start/finish 排在恢复之后，避免启动竞态。
- 历史 start/finish 错误只记录日志，不阻止 spawn、不改写真实退出结果；读取异常返回安全的 500/`ok:false`，前端区别于合法空历史。

### historyRevision 时序

- `historyRevision` 初始为 0，并通过统一 snapshot 进入 status 与 SSE。
- close 先清理匹配的 currentRun 并释放构建槽，再异步串行持久化终态；只有 `historyStore.finish()` 成功后才递增 revision 并广播。
- finish 失败不递增、不发虚假通知；旧 run 的迟到完成不会清除或恢复新 run。
- 前端仅接受严格递增 revision；首次 `-1 → 0` 和后续增长刷新历史，相同/倒退/缺失 revision 不刷新。刷新不依赖首页可见性，且 generation token 阻止旧响应覆盖新列表。

### 原功能兼容

- 原构建脚本路径、Android/iOS 请求映射、环境校验、单构建保护、日志、蒲公英数据流均保留。
- Git 状态、分支切换、Pull Rebase、最近提交以及请求竞态保护均由现有回归测试覆盖并通过。
- 原项目加载/新增、Hash 路由、运行中导航保护、SSE/status 恢复与详情页应用身份恢复均通过全量测试。

## 剩余验收说明

静态结构、行为契约、持久化探针和完整自动测试均已验证。唯一未执行项是真实浏览器像素级视觉检查，因为本环境监听 `0.0.0.0:4173` 会被沙箱以 `EPERM` 拒绝；该限制不改变 READY 结论。若在可监听端口的环境发布前有条件，可补做桌面、900px 和 640px 三档人工视觉走查。
