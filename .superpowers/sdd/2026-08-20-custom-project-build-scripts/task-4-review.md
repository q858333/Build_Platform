# Task 4 Fix Round 1 独立复核

复核日期：2026-08-20

## Verdict

- **Spec verdict: PASS**
- **Quality verdict: PASS**

上一轮的两个问题均已正确修复，未发现新的阻塞或分级问题。

## Fix verification

### iOS 导出方法

`examples/custom-build-ios.sh` 现在根据 `BUILD_ENV` 选择导出方法：

- `test` → `release-testing`
- `production` → `app-store-connect`

使用临时工程和 fake `xcodebuild` 实际执行两个环境。探针从脚本生成的临时 ExportOptions plist 中读取 method，并确认两次均执行 archive 与 `-exportArchive`、退出码均为 0、临时 plist 均已清理。

### 信号退出与清理

使用 fake `xcodebuild` 在 archive 阶段分别向父 Bash 发送信号，实测：

| 信号 | 脚本退出码 | 临时 plist | `-exportArchive` |
|---|---:|---|---|
| `TERM` | 143 | 已清理 | 未执行 |
| `HUP` | 129 | 已清理 | 未执行 |
| `INT` | 130 | 已清理 | 未执行 |

`EXIT` cleanup 与独立 signal handler 的组合行为正确，不会在信号后继续导出。

## Regression checks

- `bash -n examples/custom-build-ios.sh`：exit 0。
- `bash -n examples/custom-build-android.sh`：exit 0。
- 参数枚举：12/12 个标准变量、11/11 个兼容变量均仍在文档中，无缺项。
- 文档、examples、README 的 secret/local-path 扫描：无真实 Key 赋值、本机 `/Users/` 或 `/home/` 路径、私钥头等命中。
- 文档继续明确：脚本是打包机本地已有文件、不会由网页上传；自定义脚本负责完整构建与蒲公英上传；`PGYER_DOWNLOAD_URL` 和 `PGYER_QR_CODE_URL` markers 与服务端解析合同一致。

## Findings

无。
