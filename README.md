# 移动端打包网页

## 启动

```bash
cd mobile-build-dashboard
npm run dev
```

本机访问：`http://127.0.0.1:4173`

启动日志中还会输出局域网访问地址。

## 目录

- `public/`：网页、样式和前端逻辑
- `server.mjs`：本地打包服务
- `config/build.env`：项目路径、Scheme 等普通构建配置
- `config/secrets.env`：蒲公英 API Key 等本机密钥，已被 Git 忽略
- `config/secrets.env.example`：不含真实值的密钥配置模板，可提交到 Git
- `config/projects.json`：网页新增并自动识别的工程列表（首次保存工程时生成）
- `outputs/build_ios.sh`：iOS 打包脚本
- `outputs/build_student_debug.sh`：Android 打包脚本
- `outputs/pgyer/`：蒲公英上传脚本

密钥统一填写在 `config/secrets.env`。新增环境时先复制模板：

```bash
cp config/secrets.env.example config/secrets.env
```

然后只在 `config/secrets.env` 中填写真实值。该文件已加入 `.gitignore`，请勿使用 `git add -f` 强制提交。修改后需要重启服务。

## 新增工程

在网页点击“新增工程”，浏览打包 Mac 的目录并点击“识别当前目录”。系统会自动识别：

- Git 仓库根目录
- Android Gradle 工程及 Application 模块
- iOS Workspace/Project、共享 Scheme 和 Podfile

目录浏览范围由 `config/build.env` 中的 `PROJECT_BROWSE_ROOTS` 控制，当前设置为 `/`，可浏览整台构建机并手动输入绝对目录。多个受限根目录可使用英文冒号分隔，修改后需要重启服务。网页开放给局域网时，请只允许可信设备访问。

需要为新增工程配置自己的构建流程时，请参阅[新增工程自定义打包脚本](docs/custom-build-scripts.md)。
