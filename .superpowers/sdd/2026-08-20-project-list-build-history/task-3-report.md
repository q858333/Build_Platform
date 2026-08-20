# Task 3 Report: 项目首页列表与最后构建状态

## Status

完成。项目首页已由卡片网格改为按 Android / iOS 分组的一行一应用列表，并接入最后构建历史。

## RED evidence

先扩展 `tests/ui-contract.test.mjs`，随后运行：

```text
node --test tests/ui-contract.test.mjs
tests 32, pass 26, fail 6
```

失败集中在新增契约：缺少 `.project-list` / `.project-row`、七列与平台分组、历史格式化与读取函数、构建结束刷新。

## GREEN evidence

最终运行：

```text
node --check public/app.js
node --test tests/ui-contract.test.mjs
# tests 32, pass 32, fail 0

npm test
# tests 75, pass 75, fail 0
```

## Files

- `public/index.html`：保留 `#projectCards`，容器 class 改为 `project-list`。
- `public/styles.css`：七列桌面列表、状态颜色、900px 精简列与 640px 标签/值堆叠布局。
- `public/app.js`：平台分组行、历史读取/格式化/渲染、generation 竞态保护、终态和返回首页刷新。
- `tests/ui-contract.test.mjs`：新增列表语义、单按钮行、状态/时间/环境、刷新、竞态和响应式契约。

## Self-review

- 每个 BuildApp 只生成一个原生 `<button>` 行，无嵌套交互元素，保留 Hash 路由。
- Git 与历史请求在基础行渲染后独立发出，各自使用同一 generation 防止旧响应覆盖新列表。
- 历史按 `app.key` 合并；running 使用 `startedAt`，终态使用 `finishedAt`；合法日期输出 `<time datetime>`。
- 动态项目、目标、分支、日期和状态文本均经转义或 `textContent` 写入。
- 无记录、接口失败和非法记录分别显示从未打包或读取失败，不清空项目/Git 内容。
- 现有详情页、构建、Git、日志与 Pgyer 契约均通过全量回归。

## Concerns

无已知阻塞。当前测试以静态 UI 契约和全量 Node 测试为主，未在真实浏览器中做像素级视觉验收。

## Review follow-up: historyRevision

根据 `task-3-review.md` 修复了历史落盘与 SSE 终态通知之间的竞态：

- 新增 `latestHistoryRevision`，初始 status 与 SSE 仅在收到更大的 `historyRevision` 时读取历史；相同或更旧 revision 不重复请求。
- revision 增量读取不依赖项目首页可见性，并继续携带当前 `projectCardsGeneration`，旧页面响应不能覆盖新一代列表。
- 移除 `previousBuildRunning` + 首页可见性推断刷新；现在只消费服务端在历史持久化完成后广播的 revision。
- `navigateToProjects()` / `renderProjectHome()` 的主动刷新保持不变。
- HTTP 500、`ok:false`、畸形 body 均映射为全行“读取失败”，仅合法 `{ ok: true, records: {} }` 表示“从未打包”。

Follow-up RED：

```text
node --test tests/ui-contract.test.mjs
# tests 33, pass 31, fail 2
```

失败分别为缺少 revision 增量判定和失败响应映射。新增测试会执行提取出的纯函数，覆盖初始/递增/相同/倒退 revision，以及 500、`ok:false` 和合法空历史。

Follow-up GREEN：

```text
node --check public/app.js
node --test tests/ui-contract.test.mjs
# tests 33, pass 33, fail 0

npm test
# tests 79, pass 79, fail 0
```
