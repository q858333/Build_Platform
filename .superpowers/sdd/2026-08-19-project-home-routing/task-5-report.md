# Task 5 最终兼容验证报告

验证日期：2026-08-20  
范围：当前工作区，只读检查生产与测试文件；本报告是唯一新增文件。

## 命令与精确结果

| 命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `node --check server.mjs` | 0 | 通过；无语法错误输出。 |
| `node --check public/project-routing.js` | 0 | 通过；无语法错误输出。 |
| `node --check public/app.js` | 0 | 通过；无语法错误输出。 |
| `npm test` | 0 | 通过；`37` tests，`37` pass，`0` fail，`0` cancelled，`0` skipped，`0` todo。 |
| `node -e "const fs = require('node:fs'); const html = fs.readFileSync('public/index.html', 'utf8'); const ids = [...html.matchAll(/ id *= *[\"']([^\"']+)[\"']/g)].map((match) => match[1]); const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))]; if (duplicates.length) { console.error('Duplicate HTML IDs:', duplicates.join(', ')); process.exit(1); } console.log('Unique HTML IDs:', ids.length, 'total,', new Set(ids).size, 'unique');"` | 0 | 原始摘要：`Unique HTML IDs: 59 total, 59 unique`。脚本在发现任一重复 ID 时输出重复项并以退出码 1 失败。 |
| `rg -n -e '/api/projects' -e '/api/build' -e '/api/git/status' -e '/api/git/pull' -e '/api/git/switch' -e '/api/events' public/app.js` | 0 | 六类调用均存在；完整原始输出见下方。 |

API 调用检索原始输出：

```text
299:    const response = await fetch(`/api/git/status?${params}`);
462:    const response = await fetch("/api/projects");
503:    const response = await fetch("/api/projects/detect", {
532:    const response = await fetch("/api/projects/save", {
605:    const response = await fetch("/api/build", {
660:    const response = await fetch(`/api/git/status?${params}`);
710:    const response = await fetch("/api/git/switch", {
769:    const response = await fetch("/api/git/pull", {
819:const events = new EventSource("/api/events");
```

## 设计覆盖审计

| 验收项 | 状态 | 证据 |
| --- | --- | --- |
| 四个内置应用卡片 | 覆盖 | `tests/project-routing.test.mjs` 分别断言 Android student/teacher 展开为 2 张卡，以及内置 iOS student/teacher 工程生成 2 张卡；相关测试均通过。 |
| Empty/projects/valid/invalid Hash | 覆盖 | 模型测试覆盖空 Hash、`#/projects`、含空格/中文的有效 Hash 往返、畸形及未知 Hash；缺失项目由 `resolveBuildApp()` 返回 `null`。UI 静态契约覆盖无效项目提示。 |
| 刷新恢复与固定项目详情 | 覆盖（静态契约） | `renderRoute()` 在启动数据加载后及 `hashchange` 时解析当前 Hash，`activateBuildApp()` 从路由固定 `activePlatform`、`activeProject` 和应用目标；测试确认详情页不绑定平台、项目、目标切换监听器。 |
| Android/iOS 环境目标映射 | 覆盖（源码审计） | Android 环境将当前路由模块映射到 `assembleDebug/assembleRelease`；iOS 环境从同一工程目标中选择 test/production Scheme，并保留版本号、构建号到 `/api/build` 请求体。 |
| Git snapshot/Pull/switch 兼容 | 覆盖 | `/api/git/status`、`/api/git/pull`、`/api/git/switch` 调用仍在；测试覆盖 Pull Rebase 服务端契约、脏工作区拒绝、detached/no-upstream 拒绝、成功路径、最近提交 UI，以及过期 Git 状态响应隔离。 |
| 构建运行状态返回与浏览器后退保护 | 覆盖（静态契约） | 测试断言 `render(snapshot)` 同步 `buildRunning` 并禁用返回按钮；返回与 `hashchange` 均先经过守卫，离开时恢复当前项目 Hash并写入非阻塞提示。日志流断线保持最后构建状态。 |
| 新项目保存回首页并重建卡片 | 覆盖（静态契约） | 测试断言成功路径按“关闭弹窗 → `#/projects` → `await loadProjects()` → 成功日志”执行；失败时保留弹窗。 |
| 响应式 3/2/1 项目网格 | 覆盖 | CSS 及契约测试确认默认 3 列、`max-width: 900px` 为 2 列、`max-width: 640px` 为 1 列。 |
| 既有构建/日志/Pgyer 行为仍接线 | 覆盖（静态契约） | `/api/build` 与 `/api/events` 仍接线；原有构建、日志过滤/自动滚动、Pgyer DOM ID 均由 UI 契约保留；`render()` 仍消费 `snapshot.pgyer.downloadUrl/qrCodeUrl` 并控制结果区。 |

## Gaps

- 当前测试以纯函数测试和源码/DOM 静态契约为主，没有真实浏览器端到端测试；因此刷新恢复、浏览器前进/后退、运行中 Hash 恢复、键盘点击卡片的结论没有真实浏览器执行证据。
- Android Debug/Release 与 iOS test/production Scheme 映射经过源码审计，但没有针对请求体和环境切换结果的专门行为测试。
- Git Pull/switch、构建、SSE 日志和 Pgyer 展示保留了调用与静态契约，但本次未启动服务连接真实项目或外部服务做集成验证。

## 结论

Task 5 规定的静态检查、完整测试、DOM ID 唯一性和前端 API 调用检查全部通过。未发现阻断性兼容问题；上述 gaps 属于验证深度限制。
