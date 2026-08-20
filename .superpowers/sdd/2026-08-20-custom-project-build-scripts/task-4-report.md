# Task 4 报告：使用说明、示例与最终验证

## 状态

完成。

## 文件

- 新增 `docs/custom-build-scripts.md`：按约定顺序说明配置流程、选择优先级、12 个标准变量、11 个兼容变量、自定义参数、安全、示例、产物/蒲公英约定和排错。
- 新增 `examples/custom-build-android.sh`：可移植 Android 语法示例，按环境选择 Debug/Release Gradle 任务。
- 新增 `examples/custom-build-ios.sh`：可移植 iOS 语法示例，优先 workspace、可选 CocoaPods、数组化归档/导出参数、按环境选择导出方式和临时 ExportOptions 清理。
- 修改 `README.md`：增加指南链接，并将已有启动示例改为不含本机绝对路径的相对路径。

## 验证

以下命令在最终文件内容上执行并全部以状态码 0 完成：

- `bash -n examples/custom-build-android.sh`
- `bash -n examples/custom-build-ios.sh`
- `rg -n 'BUILD_PLATFORM|BUILD_ENV|BUILD_PROJECT_DIR|BUILD_TARGET|PGYER_API_KEY' docs/custom-build-scripts.md`
- `node --check lib/custom-build-config.mjs`
- `node --check lib/build-history.mjs`
- `node --check server.mjs`
- `node --check public/project-routing.js`
- `node --check public/app.js`
- `npm test`：114 项通过，0 项失败、跳过或取消。

## 注入探针

探针在临时目录创建文件名含空格的 `.sh`，使用 `spawnSync("/bin/bash", [scriptPath], ...)` 执行，并注入：

- `BUILD_ENV=production`
- 含空格的 `BUILD_PROJECT_DIR`
- 含空格的 `BUILD_TARGET`
- 含字面量 `$()` 的自定义 Value

结果：`exit=0`、`spaced_arg=true`、`values_exact=true`、`side_effect=false`。脚本逐字收到四个值，命令替换标记文件未生成；临时目录已清理。

## Fix round 1 探针

使用临时目录中的受控 fake `xcodebuild` 执行真实示例脚本，不新增仓库测试文件。

RED：

- `test` 预期/实际均为 `release-testing`。
- `production` 预期 `app-store-connect`，实际为 `release-testing`，探针状态码 1。
- 阻塞归档期间发送 TERM 后，旧脚本继续调用了 export（`continued_export=true`）。

GREEN：

- `test` 生成的 ExportOptions method 精确为 `release-testing`。
- `production` 生成的 ExportOptions method 精确为 `app-store-connect`。
- 阻塞归档期间发送 TERM 后脚本以 143 退出，且未调用 export（`continued_export=false`）。
- 探针状态码 0，临时目录已清理。

## 自审

- 文档九部分顺序与 brief 一致，变量名和值对照实现核验。
- 两个示例均使用要求的 shebang、`set -euo pipefail`、必填变量校验和路径/参数引用。
- iOS 示例使用参数数组，按 `BUILD_ENV` 选择 `release-testing`/`app-store-connect`，支持可选版本号/构建号，并使用 `mktemp` + `trap` 清理 ExportOptions。
- `EXIT` trap 仅负责清理；HUP、INT、TERM handler 清理后分别以 129、130、143 退出，不会继续导出。
- 示例不打印任何 Key，也不依赖具体工程路径、模块或 Scheme。
- 新增内容未包含真实密钥或本机绝对路径。
- 未添加依赖、未提交、未调用子代理。

## 关注点

无阻塞问题。示例刻意不包含工程特定签名、flavor 或上传实现，使用者需要按自己的工程和发布服务补充这些部分。
