# Task 1 Report: 构建历史存储模块

## Status

完成。新增版本化构建历史存储、严格记录过滤、原子持久化、构建开始/结束更新及中断恢复。

## TDD evidence

- RED: `node --test tests/build-history.test.mjs` 退出码 1，因 `lib/build-history.mjs` 尚不存在而产生预期的 `ERR_MODULE_NOT_FOUND`。
- GREEN: 实现最小模块后，同一命令 12/12 通过。
- Refactor: 清理测试中的未使用导入，并为预期失败路径注入静默警告，保持测试输出干净。
- Review RED: 增加非法环境读入过滤与 `start()` 拒绝测试后，定向测试 11/13 通过、2 个预期失败，分别暴露读取和写入入口接受 `prodution` 的缺陷。
- Review GREEN: 将 `environment` 限制为 `test|production` 后，定向测试 13/13 通过。

## Files

- `lib/build-history.mjs`
- `tests/build-history.test.mjs`
- `.superpowers/sdd/2026-08-20-project-list-build-history/task-1-report.md`

## Verification

- `node --check lib/build-history.mjs`: 退出码 0。
- `node --test tests/build-history.test.mjs`: 13/13 通过，0 失败。
- `npm test`: 61/61 通过，0 失败。

覆盖历史键、开始、成功/失败结束、非负耗时、应用隔离、重启读取、缺失文件、损坏 JSON、非法文档/状态/时间/环境/记录、0600 权限、成功原子替换、唯一临时文件清理和中断恢复。

## Self-review

- 文档始终规范化为 `{ version: 1, records: {} }`。
- 单条坏记录被过滤并逐条警告；整体损坏安全降级，不阻止调用者。
- `environment` 在读取和开始写入两条路径都仅接受 `test|production`。
- 临时文件与目标同目录，使用 `wx`、随机 UUID 和 `0600`，成功后原子重命名；失败只清理本次临时文件。
- 成功路径测试在替换前保持旧目标文件描述符打开：替换后旧观察者仍读取完整旧文档，而目标路径读取完整新文档，并验证目录没有临时残留。
- `finish` 仅允许最终状态，保留 `startedAt`，并对系统时钟回拨将耗时钳制为零。
- `recoverInterrupted` 对同批记录使用同一个注入时间，且不改写已完成记录。

## Concerns

- 存储 API 面向当前单进程服务的顺序调用；未加入跨进程锁或并发写合并，这不在本任务要求内。
- 未单独模拟底层 `FileHandle.writeFile()` 或 `close()` 失败：Node 文件系统 API 没有稳定、可移植的真实故障触发方式；为此加入文件系统依赖注入会扩大公开/内部设计，仅服务测试。现有真实 rename 失败用例覆盖同一 catch 清理路径，并验证只删除本次临时文件。
