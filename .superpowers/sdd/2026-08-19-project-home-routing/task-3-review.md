# Task 3 Review: 项目首页路由与详情激活

## Verdict

- **Spec: FAIL**
- **Quality: CHANGES_REQUESTED**

## Findings

### Medium

1. **详情 Git 状态存在跨路由的异步回写竞态，前进/后退后可能显示并操作错误项目的 Git 上下文。**  
   位置：`public/app.js:371`、`public/app.js:380-393`、`public/app.js:636-674`

   `activateBuildApp()` 每次进入有效详情都会无等待地调用 `loadGitStatus()`。请求参数虽然在 `fetch()` 前由当时的全局激活状态构造，但响应回来后没有请求序号、项目 ID 或当前 Hash 校验，直接覆盖 `gitDirty`、分支、工作区、工程路径、提交列表和分支选项。用户快速从项目 A 切到项目 B（包括浏览器前进/后退）时，如果 A 的请求较晚完成，页面路由和标题会是 B，Git 区域却会成为 A；`switchBranchButton` 也会依据 A 的 dirty 状态启停，破坏“页面刷新和浏览器前进、后退应保持正确位置”下的详情一致性及既有 Git 操作兼容性。

   建议让详情 Git 请求绑定激活快照，例如传入 `{ projectId, platform, iosApp }` 并在写 DOM 前确认仍与当前激活路由一致，或使用递增 request token / `AbortController` 取消旧请求。应增加一个可控响应顺序的行为测试：先激活 A、再激活 B、让 B 先返回而 A 后返回，最终 Git UI 和 dirty 状态必须仍属于 B。

## Spec Compliance Notes

- 路由导入、四个要求的命名函数、`buildApps` 状态、卡片 Hash 导航、返回导航、`hashchange`、空 Hash 规范化和无效路由一次性提示均已实现。
- 首页卡片按唯一项目发起独立 Git 状态请求，只更新卡片分支节点，未调用会修改详情状态的全局 `loadGitStatus()`；单次渲染内满足唯一项目读取与失败不阻塞导航。
- Android 激活将路由 `appTarget` 同时映射到 `activeAndroidApp` 和 `activeProjectTarget`，并保留环境更新 Gradle task。
- iOS 激活保留当前环境，按 target ID 是否包含 `test` 选择测试/正式 Scheme并回退首项，路由应用身份正确写入 `activeIosApp`。
- 构建请求体字段保持原样；环境选择、Git Pull/切换、日志、工程弹窗、Pgyer、初始 `/api/status` 和 EventSource 入口仍在。平台、工程及目标切换监听器已移除。
- 但上述跨路由 Git 回写使有效路由恢复后的详情状态不总是与当前项目一致，因此整体 Spec 判定为 FAIL。

## Test Review

未重跑报告中已执行的测试。报告记录语法检查、17/17 定向契约测试和 31/31 全量测试通过。新增 UI 契约主要是源码正则断言，不能覆盖异步路由竞态；报告自身也已指出缺少真实浏览器中的 History 与异步请求竞态验证。
