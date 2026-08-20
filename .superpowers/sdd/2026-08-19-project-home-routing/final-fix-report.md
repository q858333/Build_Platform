# Final review fix report

## Result

已修复 `final-review.md` 中全部 Critical、Important 和两个 Minor，不改构建脚本与配置文件。

## TDD evidence

- RED：新增路由页内导航、iOS Scheme 显式映射、快照 revision/身份、Git 与卡片竞态契约后，定向测试为 23 passed / 5 failed；纯函数测试因缺少 `selectIosTarget` 导出失败。
- RED：新增服务端 Scheme 映射纯函数测试后，测试因 `lib/ios-scheme-mapping.mjs` 不存在而失败。
- GREEN：实现后 `npm test` 全部通过；`server.mjs`、`public/app.js`、`public/project-routing.js` 均通过 `node --check`。

## Finding 对照

1. Critical / Hash 被页内锚点覆盖：详情品牌及侧栏改为原生按钮，通过 `data-scroll-target` + `scrollIntoView()` 定位，保留可访问名称，不再修改路由 Hash。
2. Critical / 构建恢复与乱序：服务端快照加入单调 `stateRevision` 和 `projectId/projectTarget/appTarget`；构建开始、结束分别递增。前端缓存最新服务端快照并拒绝旧 revision；项目加载后优先按运行身份恢复 Hash。运行项目找不到时保持构建锁、显示错误且不清空 Hash。
3. Important / iOS Scheme 猜测：内置目标及保存目标均持久化 `variant`。新增 iOS 工程明确选择测试、正式 Scheme；前后端校验存在且不同。激活和切换环境仅按 `variant` 选择，缺失映射时禁用构建并记录可见错误；服务端再次校验 Scheme 与环境一致。
4. Important / 弹窗错误不可见：新增 `aria-live="assertive"` 的可见错误区；目录读取、工程识别和保存错误均写入，成功/重试时清除。
5. Important / Git 跨路由写回：Pull 和切分支均捕获完整请求上下文，响应仅能写回原上下文；操作期间 `gitOperationRunning` 锁住返回与 Hash 导航，完成后释放。
6. Minor / 卡片分支旧响应：加入 `projectCardsGeneration`，旧渲染代次响应不再写入新卡片。
7. Minor / 蒲公英旧结果：快照无下载地址时始终隐藏结果，并清除二维码 `src` 与下载链接 `href`。

## Verification

- `npm test`：45/45 passed。
- `node --check server.mjs`：passed。
- `node --check public/app.js`：passed。
- `node --check public/project-routing.js`：passed。

## Remaining concerns

- 当前测试覆盖纯函数、服务端源码契约和 DOM 契约；项目尚未引入浏览器自动化环境，因此未执行真实浏览器的 fetch/SSE 乱序端到端测试。
- 旧版已保存且没有 `target.variant` 的自定义 iOS 项目会被安全禁用，需要在项目配置中重新保存并明确选择两个 Scheme。

## Final re-review addendum

- RED：将顺序测试改为要求 `sequence` 严格递增（相等也拒绝），并新增 iOS 正式 Scheme、Android 目标完整身份恢复纯函数测试；测试因缺少导出失败。新增弹窗消息祖先契约后，测试确认消息仍位于隐藏的 `#detectionResult` 中。
- GREEN：服务端每次生成/发送快照都分配递增 `sequence`；客户端只接受严格更新的 sequence。`buildSubmissionPending` 在 POST 提交窗口阻止迟到 idle 快照解除乐观构建锁，直到 POST 失败或接收运行快照。
- GREEN：运行恢复现在应用 `snapshot.projectTarget`；iOS 同步目标的 `variant` 和环境选择，Android 同步具体目标。
- GREEN：`#projectDialogError` 已移动到 `#detectionResult` 外，首次目录读取、目录切换、识别及保存错误均不受隐藏祖先影响。
- 最终复验更新为 `npm test` 48/48 passed，全部相关 JavaScript 语法检查通过。
