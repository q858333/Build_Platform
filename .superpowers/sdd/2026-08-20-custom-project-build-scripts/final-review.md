# 自定义工程打包脚本最终综合复核

复核日期：2026-08-20

## Verdict

**READY**

最终唯一阻断项已经修复并通过 scoped re-review。自定义脚本配置、执行、全渠道脱敏、UI 竞态/无障碍、文档示例及编辑态敏感值视觉掩码均满足验收合同；未发现剩余分级问题。

## Findings

### RESOLVED — 敏感自定义参数编辑态视觉掩码

位置：`public/index.html:253-257`、`public/styles.css:237-243`、`public/app.js:691-718, 1093-1099`

新增 `maskSensitiveBuildEnvText` 按行使用第一个 `=` 分隔 Key/Value；Key 包含 `KEY`、`TOKEN`、`SECRET` 或 `PASSWORD` 且 Value 非空时，按 Unicode code point 数量替换为 `•`。非敏感行、空敏感值、换行形式及首个等号后的完整 Value 均保持正确结构。

DOM 使用 `aria-hidden="true"` 的 `<pre id="customBuildEnvPreview">` 作为纯视觉层；预览只通过 `textContent` 接收 masked 文本。真实 textarea 保持可聚焦、可编辑且不对辅助技术隐藏；敏感态将原文字色设为透明并保留可见 caret，preview 与 textarea 共用宽度、最小高度、等宽字体、行高、tab、wrap，并匹配 border/padding；双轴 scroll 明确同步。reset/close/candidate switch 清空 raw value、preview text、敏感 class 和预览滚动位置。

保存路径仍校验并提交 `customBuildEnv.value` 原文，masked preview 不进入 payload、日志、错误或其他渲染位置。新增回归测试覆盖四类 substring、首个等号、Unicode、空值、非敏感值、DOM/ARIA、透明文本与 caret、scroll、reset 和 raw payload。

### Critical

无。

### Major

无。

### Minor

无。

## 需求核对

- **新工程默认脚本必填：PASS。** 前端保存前拒绝空默认路径；服务端 `prepareSavedBuildConfig` 再次强制默认路径，重新保存同样适用。
- **三层脚本选择：PASS。** test/production 覆盖优先，其次 default；专项测试覆盖两种环境。
- **旧项目回退：PASS。** 仅缺少 `buildScripts` 的旧记录选择平台内置脚本；显式自定义路径失效时不静默回退。
- **文件浏览安全：PASS。** `/api/fs/files` 仅接受 `.sh`，目录先 realpath 并验证 browse-root 边界，只列 `Dirent.isFile()` 普通 `.sh` 文件，目录/文件稳定排序；保存和构建前均重新 realpath 校验，符号链接逃逸与根前缀碰撞有测试。
- **保存不泄密：PASS。** `/api/projects` 显式剥离 `buildScripts`/`buildEnv`，只返回摘要和变量名；保存错误与本地日志不回显 Value/脚本路径；敏感编辑值由 overlay 视觉掩码，保存仍只提交 raw textarea 原值。
- **spawn/env：PASS。** 自定义脚本固定 `spawn("/bin/bash", [canonicalScript])`、`cwd=project.path`；路径不参与命令拼接。环境为 process env 后合并经校验的 custom env 与标准/兼容变量，系统合同值最终覆盖；非当前平台兼容变量为空。
- **全渠道脱敏：PASS（运行输出边界）。** child stdout/stderr/error 使用跨 chunk stateful redactor；所有 `appendLog`、snapshot/status/SSE 的 display 字段再经统一敏感边界；QR/下载 marker 只从脱敏 stdout tail 解析。身份字段 `projectId/projectTarget/appTarget` 按既定路由合同保留原值。
- **构建槽/历史生命周期：PASS。** slot 同步预留；spawn 前校验失败由 `finally` 释放；close 时先释放匹配 token，再串行持久化终态；旧异步完成不能清除新构建的敏感集合。
- **UI 竞态：PASS。** 文件浏览请求由 generation + mode + field 三元身份保护；导航、模式切换、文件选择、候选切换、关闭/重开均使旧请求失效，陈旧成功与错误不写 DOM。
- **UI 无障碍/响应式：PASS。** 路径 input 有 label 且 readonly，六个原生按钮有字段级 accessible name；参数参考使用 details；640px 下堆叠且按钮最小高度 44px。
- **文档与示例：PASS。** 指南顺序、12 个标准变量、11 个兼容变量、选择/回退、安全、产物/Pgyer marker 和排错齐全；Android/iOS 示例符合 Bash 语法，iOS test/production 分别使用 `release-testing`/`app-store-connect`，信号 handler 清理后以约定非零状态退出。

## SIGTERM 竞态测试专项结论

`tests/build-history-server.test.mjs` 采用：

```sh
trap '' TERM; while :; do :; done
```

这是 `/bin/sh` 内建 `trap` 加内建空命令循环，不启动外部 `sleep` 或其他孙进程。TERM 被忽略后，`runCommand` 的 grace timer 对同一 shell PID 发送 SIGKILL，并只在 child `close` 后解析。测试还以 `process.kill(pid, 0)` 断言 PID 已不存在。

复核结果：该修正对于目标竞态是可靠的，并消除了此前 external sleep 可能遗留孤儿的路径。专项测试连续运行 30 次均通过；独立进程探针在 TERM 前用 `pgrep -P` 确认 child count 为 0，随后确认 `signal=SIGKILL` 且 shell PID 为 `ESRCH`。忙循环只持续约 120ms，虽会短暂占用一个 CPU 核，但不构成功能或可靠性问题。

## Fresh verification evidence

- `node --test tests/ui-contract.test.mjs`：46 tests，46 pass，0 fail/cancel/skip，exit 0（最终修复 scoped re-review）。
- `npm test`：117 tests，117 pass，0 fail/cancel/skip，exit 0（最终修复后 fresh run）。
- `node --check server.mjs lib/*.mjs public/*.js tests/*.mjs`：全部 exit 0。
- `bash -n examples/*.sh outputs/*.sh outputs/pgyer/*.sh`：全部 exit 0。
- SIGTERM/SIGKILL 专项测试连续 30 次：30/30 pass。
- 独立孤儿探针：builtin loop 子进程数 0；TERM 后升级 SIGKILL；shell PID 已回收。
- 临时注入探针：脚本路径、工程目录和 target 均含空格时成功；`BUILD_ENV`、`BUILD_PROJECT_DIR`、`BUILD_TARGET` 精确一致；自定义 Value 中 `$(touch ...)` 保持字面量，未产生副作用；临时目录已清理。
- secret/local-path 扫描：未发现私钥头、常见云 Key 格式、真实本机 `/Users/`/`/home/` 示例路径或文档中的真实 `PGYER_API_KEY` 赋值；命中仅为实现/测试变量名。

## 环境说明

本轮不依赖启动监听端口即可覆盖全部测试与纯行为探针，未遇到 server listen `EPERM`。如后续请求级启动测试在该受限环境出现 `EPERM`，应按任务说明归类为沙箱限制，而非产品缺陷。
