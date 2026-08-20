# 打包平台

用于在浏览器中统一管理 Android 和 iOS 工程构建的本地 Dashboard。支持学生端、老师端、测试环境、正式环境、自定义工程、自定义打包脚本以及蒲公英上传。

## 主要功能

- 首页按项目列表展示可打包工程、上次打包时间及成功/失败状态
- 自动识别 Git 仓库、Android Application 模块、iOS Workspace/Project 和共享 Scheme
- 支持切换 Git 本地/远程分支，并通过刷新执行 `git pull --rebase`
- Android、iOS 均支持学生端、老师端、测试包和正式包
- iOS 支持修改版本号、构建号，并在打包前执行 `pod install`
- 支持为新增工程配置默认、测试、正式打包脚本和自定义环境参数
- 实时展示构建阶段、日志、总耗时、Git 分支及最近提交
- 构建成功后自动上传蒲公英，并在网页展示公开安装二维码
- 支持本机和可信局域网设备访问

## 环境要求

- macOS（iOS 构建必须使用 macOS）
- Node.js 18 或更高版本
- Android：JDK、Android SDK，以及工程自带的 `gradlew` 或本机 Gradle
- iOS：Xcode、Xcode Command Line Tools；使用 CocoaPods 的工程还需要安装 `pod`
- Git

## 安装与启动

```bash
git clone https://github.com/q858333/Build_Platform.git
cd Build_Platform
cp config/secrets.env.example config/secrets.env
npm run dev
```

默认地址：

- 本机：`http://127.0.0.1:4173`
- 局域网：启动日志会输出当前构建机可访问的局域网地址

如果提示 `EADDRINUSE`，说明 `4173` 端口已被其他进程占用，需要先停止旧的 Dashboard 进程再启动。

## 配置文件

### 普通配置

工程路径、Scheme、输出目录等普通配置位于：

```text
config/build.env
```

修改配置后需要重启服务。

`PROJECT_BROWSE_ROOTS` 控制网页允许浏览的目录。当前设置为 `/`，可浏览整台构建机并支持手动输入绝对路径。若要限制范围，可配置一个或多个目录，macOS 下多个目录使用英文冒号分隔：

```bash
PROJECT_BROWSE_ROOTS="/Users/deng/Documents:/Users/deng/Projects"
```

### 密钥配置

蒲公英等密钥统一保存在：

```text
config/secrets.env
```

首次使用时从模板创建：

```bash
cp config/secrets.env.example config/secrets.env
```

然后填写真实值：

```bash
PGYER_API_KEY="你的蒲公英 API Key"
```

`config/secrets.env` 已加入 `.gitignore`，不要使用 `git add -f` 强制提交。蒲公英 API Key 可在蒲公英开放平台的 API 信息页面获取。

## 新增工程

1. 在首页点击“新增工程”。
2. 浏览系统目录，或手动输入工程绝对路径并点击“前往”。
3. 点击“识别当前目录”。
4. 选择识别到的 Android 或 iOS 工程。
5. iOS 工程分别选择测试 Scheme 和正式 Scheme。
6. 选择默认打包脚本；测试、正式覆盖脚本为可选项。
7. 填写工程名称并保存。

系统会自动识别：

- Git 仓库根目录
- Android Gradle 工程和 Application 模块
- iOS `.xcworkspace`、`.xcodeproj`、共享 Scheme 和 Podfile

弹窗中的“脚本可用参数”和“查看说明与示例”提供了每个参数的用途、Android/iOS 示例脚本及复制功能。完整说明参见[自定义打包脚本文档](docs/custom-build-scripts.md)。

## 打包流程

1. 在首页选择一个项目。
2. 选择学生端或老师端，以及测试或正式环境。
3. 选择 Git 分支并刷新，平台会先执行 `git pull --rebase`。
4. iOS 可填写版本号和构建号。
5. 点击开始构建。
6. 在网页查看实时日志、构建阶段和总耗时。
7. 构建成功后查看产物目录和蒲公英安装二维码。

同一时间只允许一个构建任务运行，避免多个任务争用 Xcode、Gradle、输出目录和 Git 工作区。

## 安全提示

- Dashboard 默认监听 `0.0.0.0:4173`，局域网访问时只允许可信设备连接。
- 当 `PROJECT_BROWSE_ROOTS=/` 时，网页可列出运行用户有权限访问的系统目录。
- 不要在脚本日志中打印 API Key、Token、密码或其他敏感值。
- `config/secrets.env`、签名证书、Provisioning Profile 和私钥均不应提交到 Git。

## 项目结构

```text
public/                         网页、样式和前端逻辑
server.mjs                      本地构建服务
lib/                            Git、构建历史、自定义脚本等服务模块
config/build.env                普通构建配置
config/secrets.env.example      密钥配置模板
config/projects.json            网页新增的工程列表（首次保存时生成）
examples/                       Android、iOS 自定义脚本示例
outputs/build_ios.sh            iOS 默认打包脚本
outputs/build_student_debug.sh  Android 默认打包脚本
outputs/pgyer/                  蒲公英上传脚本
tests/                          自动化测试
```

## 测试

```bash
npm test
```

