#!/usr/bin/env bash
set -euo pipefail

# Usage:
#   IOS_APP=student ./build_ios.sh
#   IOS_APP=teacher ./build_ios.sh
#
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
CONFIG_FILE="$SCRIPT_DIR/../config/build.env"
if [[ ! -f "$CONFIG_FILE" ]]; then
  echo "Build config not found: $CONFIG_FILE" >&2
  exit 1
fi
source "$CONFIG_FILE"
PGYER_UPLOAD_SCRIPT="$SCRIPT_DIR/pgyer/upload_and_print.sh"

IOS_APP="${IOS_APP:-student}"
IOS_BUILD_VARIANT="${IOS_BUILD_VARIANT:-test}"
IOS_MARKETING_VERSION="${IOS_MARKETING_VERSION:-}"
IOS_BUILD_NUMBER="${IOS_BUILD_NUMBER:-}"
IOS_RUN_POD_INSTALL="${IOS_RUN_POD_INSTALL:-true}"
IOS_OUTPUT_DIR="${IOS_OUTPUT_DIR:-$(pwd)/outputs/ios}"
BUILD_STARTED_AT="$(date +%s)"

case "$IOS_APP" in
  student)
    IOS_PROJECT_DIR="$IOS_STUDENT_PROJECT_DIR"
    case "$IOS_BUILD_VARIANT" in
      test) IOS_SCHEME="$IOS_STUDENT_TEST_SCHEME" ;;
      production) IOS_SCHEME="$IOS_STUDENT_PRODUCTION_SCHEME" ;;
      *) echo "Unsupported IOS_BUILD_VARIANT: $IOS_BUILD_VARIANT" >&2; exit 1 ;;
    esac
    ;;
  teacher)
    IOS_PROJECT_DIR="$IOS_TEACHER_PROJECT_DIR"
    case "$IOS_BUILD_VARIANT" in
      test) IOS_SCHEME="$IOS_TEACHER_TEST_SCHEME" ;;
      production) IOS_SCHEME="$IOS_TEACHER_PRODUCTION_SCHEME" ;;
      *) echo "Unsupported IOS_BUILD_VARIANT: $IOS_BUILD_VARIANT" >&2; exit 1 ;;
    esac
    ;;
  *)
    echo "Unsupported IOS_APP: $IOS_APP. Expected student or teacher." >&2
    exit 1
    ;;
esac

if [[ -n "${IOS_PROJECT_DIR_OVERRIDE:-}" ]]; then
  IOS_PROJECT_DIR="$IOS_PROJECT_DIR_OVERRIDE"
fi
if [[ -n "${IOS_SCHEME_OVERRIDE:-}" ]]; then
  IOS_SCHEME="$IOS_SCHEME_OVERRIDE"
fi

if [[ -z "$IOS_PROJECT_DIR" ]]; then
  echo "iOS project directory is not configured for IOS_APP=$IOS_APP." >&2
  echo "Please edit the project configuration at the top of: $0" >&2
  exit 1
fi

if [[ -z "$IOS_SCHEME" ]]; then
  echo "iOS scheme is not configured for IOS_APP=$IOS_APP." >&2
  echo "Please edit the project configuration at the top of: $0" >&2
  exit 1
fi

if ! command -v xcodebuild >/dev/null 2>&1; then
  echo "xcodebuild not found. Please install Xcode and command line tools." >&2
  exit 1
fi

if [[ ! -d "$IOS_PROJECT_DIR" ]]; then
  echo "iOS project directory not found: $IOS_PROJECT_DIR" >&2
  exit 1
fi

cd "$IOS_PROJECT_DIR"

if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  GIT_BRANCH="$(git branch --show-current)"
  if [[ -z "$GIT_BRANCH" ]]; then
    GIT_BRANCH="detached@$(git rev-parse --short HEAD)"
  fi
  GIT_RECENT_COMMITS="$(git log -2 --date=format:'%Y-%m-%d %H:%M:%S' --pretty=format:'%h | %ad | %an | %s')"
else
  GIT_BRANCH="无法读取（项目目录不是 Git 工作区）"
  GIT_RECENT_COMMITS="无法读取"
fi

if [[ "$IOS_RUN_POD_INSTALL" == "true" ]]; then
  if ! command -v pod >/dev/null 2>&1; then
    echo "pod not found. Please install CocoaPods first." >&2
    exit 1
  fi

  echo "Installing iOS CocoaPods dependencies..."
  pod install
else
  echo "Podfile not detected; skipping pod install."
fi

WORKSPACE="$(find . -maxdepth 1 -name '*.xcworkspace' -print | head -n 1)"
PROJECT="$(find . -maxdepth 1 -name '*.xcodeproj' -print | head -n 1)"

if [[ -n "$WORKSPACE" ]]; then
  PROJECT_ARG=(-workspace "$WORKSPACE")
elif [[ -n "$PROJECT" ]]; then
  PROJECT_ARG=(-project "$PROJECT")
else
  echo "No .xcworkspace or .xcodeproj found in: $IOS_PROJECT_DIR" >&2
  exit 1
fi

mkdir -p "$IOS_OUTPUT_DIR"

STAMP="$(date +%Y%m%d-%H%M%S)"
ARCHIVE_PATH="$IOS_OUTPUT_DIR/${IOS_APP}/${IOS_SCHEME}-${IOS_CONFIGURATION}-${STAMP}.xcarchive"
EXPORT_PATH="$IOS_OUTPUT_DIR/${IOS_APP}/${IOS_SCHEME}-${IOS_CONFIGURATION}-${STAMP}"
GENERATED_EXPORT_OPTIONS=""

cleanup() {
  if [[ -n "$GENERATED_EXPORT_OPTIONS" && -f "$GENERATED_EXPORT_OPTIONS" ]]; then
    rm -f "$GENERATED_EXPORT_OPTIONS"
  fi
}
trap cleanup EXIT

if [[ -n "$IOS_EXPORT_OPTIONS_PLIST" ]]; then
  EXPORT_OPTIONS="$IOS_EXPORT_OPTIONS_PLIST"
else
  GENERATED_EXPORT_OPTIONS="$(mktemp "${TMPDIR:-/tmp}/ios-export-options.XXXXXX")"
  EXPORT_OPTIONS="$GENERATED_EXPORT_OPTIONS"
  cat > "$EXPORT_OPTIONS" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>${IOS_EXPORT_METHOD}</string>
  <key>compileBitcode</key>
  <false/>
  <key>destination</key>
  <string>export</string>
  <key>signingStyle</key>
  <string>automatic</string>
</dict>
</plist>
PLIST
fi

echo "Project: $IOS_PROJECT_DIR"
echo "App: $IOS_APP"
echo "Build variant: $IOS_BUILD_VARIANT"
echo "Scheme: $IOS_SCHEME"
echo "Configuration: $IOS_CONFIGURATION"
echo "Export method: $IOS_EXPORT_METHOD"
echo "Marketing version: ${IOS_MARKETING_VERSION:-project default}"
echo "Build number: ${IOS_BUILD_NUMBER:-project default}"
echo "Output: $EXPORT_PATH"

XCODE_VERSION_ARGS=()
if [[ -n "$IOS_MARKETING_VERSION" ]]; then
  XCODE_VERSION_ARGS+=("MARKETING_VERSION=$IOS_MARKETING_VERSION")
fi
if [[ -n "$IOS_BUILD_NUMBER" ]]; then
  XCODE_VERSION_ARGS+=("CURRENT_PROJECT_VERSION=$IOS_BUILD_NUMBER")
fi

xcodebuild \
  "${PROJECT_ARG[@]}" \
  -scheme "$IOS_SCHEME" \
  -configuration "$IOS_CONFIGURATION" \
  -archivePath "$ARCHIVE_PATH" \
  "${XCODE_VERSION_ARGS[@]}" \
  clean archive

xcodebuild \
  -exportArchive \
  -archivePath "$ARCHIVE_PATH" \
  -exportOptionsPlist "$EXPORT_OPTIONS" \
  -exportPath "$EXPORT_PATH"

IPA_PATH="$(find "$EXPORT_PATH" -type f -name '*.ipa' -print | head -n 1)"
if [[ -z "$IPA_PATH" ]]; then
  echo "Export finished, but no .ipa was found under: $EXPORT_PATH" >&2
  exit 1
fi

BUILD_FINISHED_AT="$(date +%s)"
BUILD_DURATION_SECONDS="$((BUILD_FINISHED_AT - BUILD_STARTED_AT))"
BUILD_DURATION_FORMATTED="$(printf '%02d:%02d:%02d' \
  "$((BUILD_DURATION_SECONDS / 3600))" \
  "$(((BUILD_DURATION_SECONDS % 3600) / 60))" \
  "$((BUILD_DURATION_SECONDS % 60))")"

echo ""
echo "========================================"
echo "iOS 打包成功"
echo "IPA 文件：$IPA_PATH"
echo "产物目录：$EXPORT_PATH"
echo "App 版本号：${IOS_MARKETING_VERSION:-项目配置原值}"
echo "构建号：${IOS_BUILD_NUMBER:-项目配置原值}"
echo "总耗时：${BUILD_DURATION_FORMATTED}（${BUILD_DURATION_SECONDS} 秒）"
echo "Git 分支：$GIT_BRANCH"
echo "最近两次提交："
echo "$GIT_RECENT_COMMITS"
echo "========================================"

if [[ ! -f "$PGYER_UPLOAD_SCRIPT" ]]; then
  echo "蒲公英上传脚本不存在：$PGYER_UPLOAD_SCRIPT" >&2
  exit 1
fi

bash "$PGYER_UPLOAD_SCRIPT" "$IPA_PATH"
