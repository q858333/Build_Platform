# Task 3 Review — Fix Round 1

## Final Verdict

- **Spec: PASS**
- **Quality: PASS**

上一轮的两个 Major 与两个 Minor 均已解决；本轮未发现新的阻断问题。

## Verification

```text
node --check public/app.js
exit 0

node --test tests/ui-contract.test.mjs
tests 43, pass 43, fail 0

npm test
tests 114, pass 114, fail 0
```

## Fix Review

### Browser request identity and invalidation — PASS

- `loadDirectory` 为每个请求递增 `browserRequestGeneration`，并在发起时捕获 `mode` 与 `field`；端点、query 和响应渲染均使用捕获值，不再使用响应时的可变全局模式。
- `isActiveBrowserRequest` 同时比较 generation、mode、field。纯行为测试验证任一维度不匹配都会失效。
- 每次目录导航及上级导航都会通过新的 `loadDirectory` generation 使旧请求失效；打开脚本模式同样生成新 token。
- `resetCustomBuildForm` 显式递增 generation，且被新增弹窗打开、dialog close 和候选切换调用。因此 reset、close/reopen、候选切换会使全部在途请求失效。
- 文件选择在恢复 project 模式前显式递增 generation，避免脚本目录响应回写；active field 随后清空。
- fetch 完成后和 JSON 解析完成后各校验一次 active identity；catch 也先校验。陈旧成功响应与陈旧异常均静默返回，不更新 DOM、不显示错误、不写日志。

### Error and log privacy — PASS

- 脚本/project 文件浏览失败只显示固定的模式相关安全文案；本地日志使用固定“读取目录失败，请检查允许访问的目录”，不拼接服务端 `error.message`。
- 保存失败的 dialog 与本地日志同样使用固定文案；catch 不读取或转发 `error.message`。
- 成功日志仍只包含工程显示名、自定义脚本已配置状态和参数数量，不包含脚本路径、`buildEnvText` 或解析后的 Value。
- 新增回归测试对浏览和保存 catch 做负向检查，防止 `error.message` 再次进入 `setProjectDialogError` 或 `addLocalLog`。

### Accessibility — PASS

六个原生按钮均有字段和动作明确的 accessible name：选择/清除默认、测试、正式打包脚本。readonly 输入仍由对应 `<label for>` 关联；640px 堆叠和 44px 最小按钮高度保持不变。

### Existing Task 3 contract — PASS

- project/script 正常路径、目录与文件分支、文件选择返回、三个字段独立清除及同步 reset 均保持正确。
- 默认脚本必填、iOS Scheme 必须完整且不同、env preview 行号/首个等号/完整保留集、精确保存 payload 均保持正确。
- 参数 details、DOM ID 唯一性、键盘原生控件和 640px 响应式契约均通过。

## Findings

无。
