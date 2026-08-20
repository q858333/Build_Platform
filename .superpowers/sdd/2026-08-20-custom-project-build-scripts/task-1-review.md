# Task 1 Independent Review — Fix Round 1

## Verdict

- **Spec: PASS**
- **Quality: APPROVED**

首轮审查提出的两个 Important 问题及测试缺口均已修复，未发现新的阻塞问题。

## Fix Verification

### RESOLVED — 保留变量集合现为不可变只读视图

`lib/custom-build-config.mjs` 将实际集合保留为模块私有的 `RESERVED_BUILD_ENV_KEY_SET`，导出冻结的 ReadonlySet-like facade。该 facade 提供 `size`、`has`、迭代、`keys`、`values`、`entries` 和语义正确的 `forEach`，不暴露 `add`、`delete`、`clear`。

独立攻击探针确认：

- `Object.isFrozen(RESERVED_BUILD_ENV_KEYS) === true`。
- `add`、`delete`、`clear` 均为 `undefined`。
- 借用 `Set.prototype.delete.call(...)` 因 incompatible receiver 抛出 `TypeError`。
- `Reflect.set` 注入变更方法和 `Reflect.setPrototypeOf` 均返回 `false`。
- 上述尝试后 `PATH` 仍存在，`parseBuildEnvText("PATH=x")` 与 `validateBuildEnv({ PATH: "x" })` 均继续拒绝。

新增测试完整检查了只读 API、迭代/entries/forEach 语义及保留校验不可关闭。

### RESOLVED — `createBuildEnvironment` 严格保持字符串映射

`createBuildEnvironment` 现在先通过 `validateBuildEnv(customEnv)` 取得安全副本，再合并系统字段。独立探针确认：

- number、boolean、null 自定义值全部拒绝。
- 带自定义 prototype 的对象拒绝。
- `BUILD_ENV` 等保留键拒绝。
- 有效输入的全部输出值均为字符串；系统字段继续通过 `stringValue` 归一化。

新增测试锁定了非字符串、自定义原型、保留键拒绝以及字符串值保持行为。

## Full Requirement Review

- **PASS**：保留集合覆盖 12 个标准变量、11 个兼容变量和 5 个进程变量，并以运行时不可变只读视图导出。
- **PASS**：文本解析忽略空行、按第一个 `=` 切分、Value 原样保留，拒绝重复、非法、危险及保留键。
- **PASS**：对象校验仅接受 plain/null-prototype 字符串映射，拒绝原型污染、保留键和非字符串值，返回安全副本。
- **PASS**：脚本路径执行 absolute/existence/regular `.sh` 检查；文件与根目录均经 realpath，并用 exact root / `root + path.sep` 边界拒绝前缀碰撞和 symlink escape。
- **PASS**：脚本选择优先级为环境覆盖、默认、fallback；仅 fallback 标记 `custom: false`，非法环境被拒绝。
- **PASS**：构建环境先合并已验证自定义变量、后写系统变量；结果始终为字符串映射。
- **PASS**：Android/iOS 标准及兼容变量映射正确，不适用平台变量为空字符串。
- **PASS**：摘要仅暴露配置状态、排序后的非空覆盖键和排序后的自定义变量名，不泄露值。

## Verification Evidence

2026-08-20 fix round 1 fresh run：

```text
node --check lib/custom-build-config.mjs        exit 0
node --test tests/custom-build-config.test.mjs  12/12 pass, 0 fail
npm test                                        91/91 pass, 0 fail
```

## Findings

- Critical: none
- Important: none
- Minor: none

## Scope Note

本轮仅更新本审查报告；未修改实现或测试。
