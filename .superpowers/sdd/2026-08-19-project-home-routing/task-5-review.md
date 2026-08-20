# Task 5 独立审查

审查日期：2026-08-20  
审查方式：只读抽查现有报告、设计、计划、测试与相关生产文件；未重跑已报告测试。

## Verdict

- **Spec: FAIL**
- **Quality: CHANGES_REQUESTED**

## 阻塞项

1. **报告中的 API `rg` 命令与其声称的结果不一致。** 报告记录为：
   `rg -n "(/api/projects\|/api/build\|/api/git/status\|/api/git/pull\|/api/git/switch\|/api/events)" public/app.js`
   在 ripgrep 的正则语义中，`\|` 匹配字面量竖线，不是 alternation；该模式不可能产生报告所列的六类独立路径命中。因此退出码 0 和行号清单不能由所记录命令支持，未满足 brief 对 required command 及 exact outcome 的可审计要求。源码抽查确认六类前端调用当前均存在，所以此项阻塞 Task 5 报告验收，但不表示产品实现缺少这些调用。

2. **HTML ID 唯一性命令不可复核。** 报告仅写 `node -e '…读取 public/index.html 并断言所有 id 唯一…'`，省略了实际脚本，无法确认它是否真正断言重复 ID、如何解析 ID，以及 `59 total, 59 unique` 的来源。`tests/ui-contract.test.mjs` 确有针对保留与新增 ID 的重复检查，但这不能替代 brief 单独要求的“运行一个 Node 脚本断言所有 HTML IDs 唯一”的完整命令证据。此项与上一项共同构成 Spec FAIL。

## 非阻塞观察

- `node --check` 三项和 `npm test` 的报告包含退出码及测试计数，形式上覆盖 brief；本审查按要求未重跑，不能独立认证运行结果。
- 四张内置应用卡片由模型测试以 Android 两目标加 iOS 两工程覆盖；这是模型层覆盖，不是“四张卡逐一点击”的浏览器行为覆盖。报告使用“模型测试”措辞，未把它夸大为端到端验证。
- Empty、`#/projects`、有效 Unicode Hash、畸形/未知 Hash 和缺失应用解析均有模型测试或源码证据。刷新恢复、浏览器前进/后退和运行中 Hash 恢复只有静态契约，报告已在 Gaps 中明确限制。
- Android Debug/Release、iOS test/production Scheme 与请求体映射可在 `public/app.js` 中追溯，但缺少专门行为测试；报告已正确列为验证深度 gap。
- Git status/Pull/switch、build、SSE 与 Pgyer 接线可在源码和契约测试中抽查到。报告将其标为兼容/静态契约，并明确没有真实项目或外部服务集成验证，结论没有超出证据边界。
- 新项目保存顺序、详情页固定项目、构建中返回保护、日志断线保留状态、响应式 3/2/1 网格均有对应静态契约或源码证据。

## 需要修正

- 用真实可执行且可产生所列命中的 `rg` 命令替换当前错误命令，并记录精确输出/退出码；例如使用未转义的 alternation，或分别检索六个路径。
- 在报告中写出完整的 HTML ID 唯一性 Node 命令（或引用仓库内完整脚本），并保留其精确输出与退出码。
- 修正并重新记录这两项验证后，若结果符合当前源码抽查，预期可将 Spec 改为 PASS、Quality 改为 APPROVED；现有设计覆盖 gaps 均为非阻塞验证深度限制。
