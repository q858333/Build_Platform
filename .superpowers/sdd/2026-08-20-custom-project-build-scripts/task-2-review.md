# Task 2 Independent Review

## Verdict

- **Spec verdict: PASS**
- **Quality verdict: PASS**

Fix round 2 增加统一敏感输出边界，覆盖所有 `appendLog` 与 snapshot/status/SSE display 字段，并用 generation token 管理跨构建 secret 生命周期。前两轮阻断问题均已解决；未发现新的阻断问题。

## Findings

### RESOLVED — 全局日志/snapshot 元数据碰撞泄密

`appendLog` 现在在日志入库与 SSE 增量发送前统一调用 active boundary；`snapshot` 对 command、target label/command、Pgyer URL 和 logs 等 display 字段递归脱敏。因此 custom value/Pgyer key 即使与 project name/path/script path/error/command/Pgyer URL 相等或只是其中子串，也不会从这些输出边界泄露。child stdout/stderr/error 仍先经 stateful streaming redactor，`buildOutputTail` 与 QR/download 解析只消费脱敏文本。

按 brief 明确例外，`projectId`、`projectTarget`、`appTarget` 身份字段保持原值；同一字符串出现在任何 display/log 字段时仍会脱敏。

### NOTE — 生命周期测试仍以 production helpers 组合为主

真实 `/bin/bash` nonzero child、真实 system child、coordinator 释放/重占用及 failed persistence 均有测试。它们仍主要手工组合 production helpers 而非启动 HTTP server，但静态复核确认实际 `startBuild` 已正确接入 boundary、streaming child wiring、preflight release 与 history finish。此项不再影响 Quality verdict。

建议后续提供可注入 spawn/history/config 的请求级 harness，直接锁定 startBuild 的 wiring 与 HTTP 响应生命周期。

## Confirmed Contracts

- `/api/projects` 显式使用 `serializeProjectForClient`；serializer 删除 `buildScripts`/`buildEnv`，只公开 `buildConfigSummary`，内部 `findProject` 仍读取完整记录。
- 保存/重存要求默认脚本，并通过 Task 1 helper 校验所有非空路径、解析并持久化规范化环境映射。
- 文件接口只接受 `.sh`，对请求目录 realpath 后做 root containment；文件要求 `Dirent.isFile()`，目录与文件均按名称排序。现实现安全地忽略 symlink entry，symlink 目录作为请求路径时仍受 realpath root 校验。
- 自定义路径在 `createBuildSpawnSpec` 中于 Git/history/spawn 前重新校验；pre-spawn return/throw 经 `finally` 释放 token，不静默回退。
- 自定义执行为 `spawn("/bin/bash", [canonicalScript], { cwd: project.path, env, stdio })`；旧项目仍直接执行平台 system script、空 args、server cwd。
- 环境合并顺序为 process env 后 createBuildEnvironment，系统合同值覆盖 process/custom；history close 后异步 finish，成功持久化后递增 revision。

## Verification

- `node --check server.mjs`: PASS
- `node --test tests/custom-build-server.test.mjs tests/build-history-server.test.mjs`: PASS, 26/26
- `npm test`: PASS, 104/104
- 额外对抗检查：对重叠/前缀、正则字符、Unicode secret 的所有可能字符串切分位置做穷举；发布片段与整串最长优先脱敏结果一致，且 flush 无 secret 泄露。

## Fix Round 1 Assessment

- 原 HIGH（child stdout/stderr 可直接 echo custom/Pgyer 值）：**已解决**。跨 chunk、重叠/前缀、正则字符、Unicode、flush、stdout、stderr、error 均由实现和测试覆盖；raw child output 不进入 appendLog、SSE、tail 或 QR 解析。
- 原 MEDIUM（token/history/system 行为缺少实际执行证据）：**大部分解决，降为 LOW**。新增测试确实启动实际 custom/system 子进程并验证 nonzero failed persistence、slot reuse 和 system cwd/command；但未穿过实际 HTTP/startBuild 编排。
- 新的阻断项是全局日志边界不脱敏：child stream 安全不等于所有 appendLog/snapshot 字段安全。

## Fix Round 2 Assessment

- 统一边界覆盖：**PASS**。appendLog、status snapshot、SSE snapshot/incremental payload、command、targets、Pgyer 与 logs 均经过 active boundary；tail/QR 只接收 streaming-redacted stdout。
- 激活时序：**PASS**。在选中 project 后立即 `replace`，早于 target/preflight error、首条 history/build log 和 spawn。
- 清理时序：**PASS**。成功路径在 history revision 最后广播之后清理；持久化失败路径在最后错误日志/SSE 之后清理；pre-spawn 路径在响应完成并释放 token 的 finally 中清理。
- 跨构建隔离：**PASS**。每次 replace 递增 generation；旧异步 completion 使用旧 token，不能清除新构建 secrets。已保存的日志和 Pgyer 值在写入时即已脱敏，清理后不会复原。
- 对抗输入：**PASS**。元数据碰撞、错误/command/Pgyer URL、重叠/前缀、正则字符、Unicode、任意 chunk 边界与 flush 均未观察到值泄漏。
- 最终无未解决的分级问题。
