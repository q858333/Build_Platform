#!/usr/bin/env bash
# iOS 自定义打包脚本示例：完成依赖安装、归档和导出，复制后按签名方式调整。
# -e：命令失败立即退出；-u：使用未定义变量时报错；pipefail：管道内任一命令失败即失败。
set -euo pipefail

# Dashboard 会自动注入这些变量；缺少任意必填变量时立即终止。
: "${BUILD_PLATFORM:?BUILD_PLATFORM is required}"
: "${BUILD_ENV:?BUILD_ENV is required}"
: "${BUILD_PROJECT_DIR:?BUILD_PROJECT_DIR is required}"
: "${BUILD_TARGET:?BUILD_TARGET is required}"
: "${BUILD_OUTPUT_DIR:?BUILD_OUTPUT_DIR is required}"

if [[ "$BUILD_PLATFORM" != "ios" ]]; then
  echo "This example only supports iOS builds." >&2
  exit 2
fi
if [[ "$BUILD_ENV" != "test" && "$BUILD_ENV" != "production" ]]; then
  echo "Unsupported BUILD_ENV: $BUILD_ENV" >&2
  exit 2
fi
# Xcode 新版导出方式：测试包使用 release-testing，正式包使用 app-store-connect。
case "$BUILD_ENV" in
  test) export_method="release-testing" ;;
  production) export_method="app-store-connect" ;;
esac
if ! command -v xcodebuild >/dev/null 2>&1; then
  echo "xcodebuild was not found." >&2
  exit 127
fi

# 仅当工程存在 Podfile 且 IOS_RUN_POD_INSTALL=true 时执行 pod install。
if [[ -f "$BUILD_PROJECT_DIR/Podfile" && "${IOS_RUN_POD_INSTALL:-false}" == "true" ]]; then
  if ! command -v pod >/dev/null 2>&1; then
    echo "pod was requested but was not found." >&2
    exit 127
  fi
  (cd "$BUILD_PROJECT_DIR" && pod install)
fi

# 优先查找 xcworkspace（CocoaPods 工程通常使用它），找不到再使用 xcodeproj。
workspace=""
project=""
while IFS= read -r -d '' candidate; do
  workspace="$candidate"
  break
done < <(find "$BUILD_PROJECT_DIR" -maxdepth 2 -type d -name '*.xcworkspace' -print0)

if [[ -z "$workspace" ]]; then
  while IFS= read -r -d '' candidate; do
    project="$candidate"
    break
  done < <(find "$BUILD_PROJECT_DIR" -maxdepth 2 -type d -name '*.xcodeproj' -print0)
fi

if [[ -n "$workspace" ]]; then
  container_args=(-workspace "$workspace")
elif [[ -n "$project" ]]; then
  container_args=(-project "$project")
else
  echo "No .xcworkspace or .xcodeproj was found." >&2
  exit 2
fi

# xcarchive、导出 IPA 和临时 ExportOptions.plist 都放在明确的位置。
mkdir -p "$BUILD_OUTPUT_DIR"
archive_path="$BUILD_OUTPUT_DIR/${BUILD_TARGET}.xcarchive"
export_dir="$BUILD_OUTPUT_DIR/ios-export"
export_options="$(mktemp "${TMPDIR:-/tmp}/custom-build-export.XXXXXX")"
# 无论成功、失败或收到终止信号，都删除临时 plist，避免 /tmp 堆积和重名。
cleanup() {
  rm -f "$export_options"
}
handle_signal() {
  local exit_code="$1"
  cleanup
  trap - EXIT
  exit "$exit_code"
}
trap cleanup EXIT
trap 'handle_signal 129' HUP
trap 'handle_signal 130' INT
trap 'handle_signal 143' TERM

# 生成 xcodebuild -exportArchive 所需的导出配置。
cat >"$export_options" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>$export_method</string>
</dict>
</plist>
PLIST

# 第一步：使用网页识别/选择的 Scheme 生成 xcarchive。
archive_command=(
  xcodebuild
  "${container_args[@]}"
  -scheme "$BUILD_TARGET"
  -configuration Release
  -archivePath "$archive_path"
  archive
)
# 网页填写版本号时覆盖工程配置；未填写则沿用工程原值。
if [[ -n "${BUILD_MARKETING_VERSION:-}" ]]; then
  archive_command+=("MARKETING_VERSION=$BUILD_MARKETING_VERSION")
fi
if [[ -n "${BUILD_NUMBER:-}" ]]; then
  archive_command+=("CURRENT_PROJECT_VERSION=$BUILD_NUMBER")
fi

"${archive_command[@]}"

# 第二步：从 xcarchive 导出可安装或可上传的 IPA。
export_command=(
  xcodebuild
  -exportArchive
  -archivePath "$archive_path"
  -exportPath "$export_dir"
  -exportOptionsPlist "$export_options"
)
"${export_command[@]}"

echo "iOS build completed."
echo "Archive: $archive_path"
echo "Exported artifacts: $export_dir"
