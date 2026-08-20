# 新增工程自定义打包脚本

## 新增工程并选择脚本

在网页点击“新增工程”，选择并识别工程目录，再完成工程名称和构建目标配置。在“打包脚本”区域：

1. 选择“默认打包脚本”。新增或重新保存的工程必须选择一个默认脚本。
2. 按需选择“测试脚本覆盖”和“正式脚本覆盖”；这两项可以留空。
3. 按行填写可选的自定义参数，然后保存工程。

脚本是打包机上已有的 `.sh` 文件，不会上传到网页。

## 脚本选择顺序与旧工程回退

- 测试环境：`buildScripts.test` → `buildScripts.default`。
- 正式环境：`buildScripts.production` → `buildScripts.default`。

环境专用脚本存在时优先使用，否则使用默认脚本。仅升级前已经存在、且没有 `buildScripts` 字段的旧工程会回退到对应平台的系统通用脚本。已配置的自定义脚本在构建时若被删除或变得不合法，构建会直接失败，不会静默回退，以免生成错误版本。

## 标准环境变量

每个自定义脚本都会收到以下 12 个变量：

| 变量 | 值 | 适用范围 |
|---|---|---|
| `BUILD_PLATFORM` | `android` 或 `ios` | 全部构建 |
| `BUILD_ENV` | `test` 或 `production` | 全部构建 |
| `BUILD_PROJECT_ID` | 网页保存的工程 ID | 全部构建 |
| `BUILD_PROJECT_NAME` | 工程显示名称 | 全部构建 |
| `BUILD_PROJECT_DIR` | 工程根目录 | 全部构建 |
| `BUILD_GIT_ROOT` | Git 根目录；无法识别时等于工程目录 | 全部构建 |
| `BUILD_TARGET` | Android 模块名或 iOS Scheme | 全部构建，含义随平台变化 |
| `BUILD_APP_TARGET` | `student`、`teacher` 或识别出的应用标识 | 全部构建 |
| `BUILD_OUTPUT_DIR` | Dashboard 建议的产物输出目录 | 全部构建 |
| `BUILD_MARKETING_VERSION` | iOS App 版本号；未填写时为空 | iOS；Android 为空字符串 |
| `BUILD_NUMBER` | iOS 构建号；未填写时为空 | iOS；Android 为空字符串 |
| `PGYER_API_KEY` | 从已被 Git 忽略的 `config/secrets.env` 读取；未配置时为空 | 全部构建；敏感值会被脱敏 |

## 兼容环境变量

为兼容已有脚本，Dashboard 还会注入以下 11 个变量。不适用于当前平台的变量为空字符串。

| 变量 | 值 |
|---|---|
| `ANDROID_PROJECT_DIR_OVERRIDE` | Android 工程目录 |
| `ANDROID_MODULE` | Android 模块名 |
| `ANDROID_APP` | Android 应用标识 |
| `ANDROID_BUILD_VARIANT` | `test` 或 `production` |
| `IOS_PROJECT_DIR_OVERRIDE` | iOS 工程目录 |
| `IOS_SCHEME_OVERRIDE` | iOS Scheme |
| `IOS_APP` | iOS 应用标识 |
| `IOS_BUILD_VARIANT` | `test` 或 `production` |
| `IOS_RUN_POD_INSTALL` | `true` 或 `false` |
| `IOS_MARKETING_VERSION` | iOS App 版本号；未填写时为空 |
| `IOS_BUILD_NUMBER` | iOS 构建号；未填写时为空 |

## 自定义 `KEY=VALUE` 参数

每行使用 `KEY=VALUE`，空行会被忽略。Key 必须匹配 `^[A-Z][A-Z0-9_]*$`，不能重复；解析以第一个等号为分隔，因此 `ENDPOINT=https://example.invalid?a=1` 的 Value 是 `https://example.invalid?a=1`。

标准变量、兼容变量和服务端保留变量（包括 `PATH`、`HOME`、`SHELL`、`PWD`、`NODE_OPTIONS`）不能被自定义参数覆盖。测试与正式环境共用同一组自定义值；需要不同逻辑时，在脚本中根据 `BUILD_ENV` 分支：

```bash
case "$BUILD_ENV" in
  test) API_BASE_URL="https://test.example.invalid" ;;
  production) API_BASE_URL="https://api.example.invalid" ;;
esac
```

Value 会原样放入子进程环境。Dashboard 不做变量展开、命令替换或 Shell 求值；例如 Value 中的 `$()` 只是普通文本。脚本自行使用 Value 时仍应始终加双引号，避免脚本自身再次解释或拆词。

页面编辑时，名称包含 `KEY`、`TOKEN`、`SECRET` 或 `PASSWORD` 的参数会自动进行视觉掩码；掩码不会改变输入框保存的原值，提交给脚本的仍是原始 Value。视觉掩码只降低旁观泄露风险，不是密钥保险库，也不能阻止脚本输出秘密。

## 安全边界

- 脚本必须位于 `PROJECT_BROWSE_ROOTS` 允许的浏览根目录中，是存在的普通文件，并以 `.sh` 结尾。
- Dashboard 固定通过 `/bin/bash` 和参数数组执行脚本，脚本路径不会拼接成命令，因此路径可以包含空格，脚本也不需要可执行权限。
- Dashboard 不展开自定义 Value。自定义值以及 `PGYER_API_KEY` 会在页面和构建日志边界脱敏。
- 脱敏不能阻止脚本主动泄密。脚本不得通过 `echo`、`set -x`、错误消息或上传参数日志打印密钥、Token、密码或其他敏感值。

## Android 与 iOS 示例

- [Android 示例脚本](../examples/custom-build-android.sh)：按 `BUILD_ENV` 选择 `assembleDebug` 或 `assembleRelease`。
- [iOS 示例脚本](../examples/custom-build-ios.sh)：发现 workspace/project、可选执行 CocoaPods，并归档和导出 IPA；示例将测试环境的导出方式设为 `release-testing`，正式环境设为 `app-store-connect`。

示例仅展示语法和参数处理，不依赖特定工程路径、模块或 Scheme。上述 iOS 导出方式是示例默认值，应按组织的签名和分发策略修改 ExportOptions。复制示例后还应按工程的签名、flavor 和上传流程调整。

## 退出码、产物与蒲公英约定

脚本退出码为 `0` 时构建成功，非零退出码会使构建失败。建议将 APK、AAB、IPA、归档或辅助日志写到 `BUILD_OUTPUT_DIR` 下，并在 stdout 打印不含秘密的产物路径；Dashboard 会收集 stdout/stderr 并展示构建日志，但不会仅因目录内出现文件就判断成功。

自定义脚本负责完整的构建过程；如果需要上传蒲公英，也由脚本自行调用上传工具或接口。Dashboard 不会替自定义脚本构建或上传，只会解析脚本输出的以下标记并展示结果：

```text
PGYER_DOWNLOAD_URL=https://download.example.invalid/app
PGYER_QR_CODE_URL=https://download.example.invalid/app/qr
```

仅在实际上传成功后打印标记，不要打印 `PGYER_API_KEY`。没有上传需求时无需输出任何蒲公英标记。

## 排错

- **路径或权限**：确认脚本和工程在 `PROJECT_BROWSE_ROOTS` 内，脚本是普通 `.sh` 文件，运行 Dashboard 的用户可读取脚本并访问工程与 `BUILD_OUTPUT_DIR`。脚本由 `/bin/bash` 读取，不要求 `chmod +x`。
- **脚本丢失**：若保存后移动或删除脚本，请重新选择并保存；构建时不会自动回退。
- **命令缺失**：Android 检查 `./gradlew` 或 `gradle`；iOS 检查 `xcodebuild`；使用 CocoaPods 时检查 `pod`。确保这些命令在 Dashboard 进程的 `PATH` 中。
- **变量缺失**：在脚本开头用 `${VAR:?message}` 尽早失败，并对照上方适用范围；可选版本号允许为空。
- **非零退出**：查看 stdout/stderr 中最早的实际错误。`set -euo pipefail` 会让未处理的失败、未定义变量或管道错误停止脚本。
- **没有产物**：确认构建命令、配置和签名正确，并检查脚本实际写入的位置；`BUILD_OUTPUT_DIR` 是建议目录，不会自动搬运产物。
- **没有二维码**：确认脚本确实完成上传，并分别输出完整的 `PGYER_DOWNLOAD_URL=` 与 `PGYER_QR_CODE_URL=` 行；只有普通日志或本地产物不会生成二维码。
