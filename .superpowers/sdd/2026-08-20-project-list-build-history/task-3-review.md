# Task 3 Re-review: 项目首页列表与最后构建状态

## Final verdict

- **Spec verdict: PASS**
- **Quality verdict: PASS**

上一轮的两个 Major 均已解决，未发现新的阻塞或重要回归。

## Previous findings resolution

### RESOLVED — SSE 终态刷新与历史落盘竞态

- 服务端快照现在包含单调递增的 `historyRevision`（`server.mjs:252, 290-312`）。
- `finishBuildRun()` 先等待 `historyStore.finish()` 成功，之后才执行 `onPersistSuccess`（`server.mjs:424-429`）。
- 成功回调递增 `historyRevision` 并调用 `broadcastState()`（`server.mjs:725-729`），因此客户端收到 revision 通知时终态记录已经可读，不再读回旧的 `running`。
- 前端 `isNewHistoryRevision()` 只接受严格递增整数：初始 `-1 → 0` 和后续递增触发读取；相同、旧值或缺失值均不重复读取（`public/app.js:91, 95-97, 182-186`）。
- revision 刷新不再受 `projectHomeView.hidden` 限制。详情页可见时也会读取；generation 检查仍阻止旧请求覆盖新一代首页列表。
- 历史持久化失败不会递增 revision 或发送虚假成功通知，仍记录错误。

### RESOLVED — 历史失败与合法空记录语义混淆

- 服务端读取失败现在返回 HTTP 500、`ok:false` 和安全空对象（`server.mjs:503-510`）。
- 前端 `readBuildHistoryResponse()` 将非 2xx、`ok:false`、缺失/非法 records 映射为 `null`，随后整行显示“读取失败”；仅 `{ ok:true, records:{} }` 被解释为合法空历史并显示“从未打包”（`public/app.js:377-395`）。

## Focused behavior review

- **初始 revision：** `latestHistoryRevision = -1`，初始快照 `0` 会触发一次 revision 读取；首页自身渲染仍按规格读取当前历史。
- **递增 revision：** 大于当前值时更新本地 revision 并读取历史。
- **相同/旧 revision：** 不读取，避免日志 SSE 或乱序旧快照造成重复请求。
- **隐藏首页：** revision 分支无可见性判断，终态完成后仍刷新；重新进入首页又以新的 generation 获取当前数据。
- **generation：** 历史与 Git 请求均在写 DOM 前检查 `generation === projectCardsGeneration`，旧响应不会覆盖新列表。
- **失败与空记录：** HTTP/body 失败显示 error；合法空 records 显示 never，语义已分离。
- **列表与路由回归：** BuildApp 键、单按钮行、动态文本转义、`<time datetime>`、状态映射、Git/历史独立更新、Hash 路由及 900/640px 布局保持符合规格。

## Verification evidence

本轮重新执行：

```text
node --check public/app.js
# exit 0

node --test tests/ui-contract.test.mjs
# tests 33, pass 33, fail 0

node --test tests/build-history-server.test.mjs
# tests 13, pass 13, fail 0

npm test
# tests 79, pass 79, fail 0
```

新增测试实际执行了 revision 判定纯函数，覆盖初始、递增、相同、旧值和缺失值；服务端测试验证通知严格发生在持久化完成之后，并验证失败不通知。未修改实现文件。

## Non-blocking note

首次启动时 `/api/status` 的初始 revision 与首页初次渲染都可能发起历史读取；generation 会保证正确性，且后续相同 revision 不再请求。该启动期小幅重复不影响验收，但未来若需要进一步压缩请求量，可在保留“每次进入首页刷新”语义的前提下合并首次加载。
