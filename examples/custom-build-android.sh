#!/usr/bin/env bash
# Android 自定义打包脚本示例：复制后请按实际模块名和产物目录修改。
# -e：命令失败立即退出；-u：使用未定义变量时报错；pipefail：管道内任一命令失败即失败。
set -euo pipefail

# Dashboard 会自动注入这些变量；缺少任意必填变量时立即终止并说明变量名。
: "${BUILD_PLATFORM:?BUILD_PLATFORM is required}"
: "${BUILD_ENV:?BUILD_ENV is required}"
: "${BUILD_PROJECT_DIR:?BUILD_PROJECT_DIR is required}"
: "${BUILD_TARGET:?BUILD_TARGET is required}"
: "${BUILD_OUTPUT_DIR:?BUILD_OUTPUT_DIR is required}"

if [[ "$BUILD_PLATFORM" != "android" ]]; then
  echo "This example only supports Android builds." >&2
  exit 2
fi

# 根据网页选择的测试/正式环境决定 Gradle 任务。
case "$BUILD_ENV" in
  test) gradle_task="assembleDebug" ;;
  production) gradle_task="assembleRelease" ;;
  *) echo "Unsupported BUILD_ENV: $BUILD_ENV" >&2; exit 2 ;;
esac

# BUILD_TARGET 可能是 :app，这里去掉开头冒号，得到模块名 app。
module_name="${BUILD_TARGET#:}"
mkdir -p "$BUILD_OUTPUT_DIR"

# 优先使用工程自带的 Gradle Wrapper，确保 Gradle 版本与工程一致。
if [[ -f "$BUILD_PROJECT_DIR/gradlew" ]]; then
  gradle_command=("/bin/bash" "$BUILD_PROJECT_DIR/gradlew")
elif command -v gradle >/dev/null 2>&1; then
  gradle_command=("$(command -v gradle)")
else
  echo "Neither gradlew nor gradle was found." >&2
  exit 127
fi

# 在子 Shell 中进入工程目录并执行，例如 :app:assembleDebug。
(
  cd "$BUILD_PROJECT_DIR"
  "${gradle_command[@]}" ":${module_name}:${gradle_task}"
)

# 注意：示例不会自动复制 APK/AAB；实际接入时应将最终产物复制到 BUILD_OUTPUT_DIR。
echo "Android build completed."
echo "Inspect module output under: $BUILD_PROJECT_DIR/$module_name/build/outputs"
echo "Copy or generate final artifacts under BUILD_OUTPUT_DIR when needed: $BUILD_OUTPUT_DIR"
