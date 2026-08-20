#!/usr/bin/env bash
set -euo pipefail

# Usage:
#   ./build_student_debug.sh
#   ./build_student_debug.sh --clean
#   ./build_student_debug.sh --install
#
# 项目路径统一在 config/build.env 中配置。

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
CONFIG_FILE="$SCRIPT_DIR/../config/build.env"
if [[ ! -f "$CONFIG_FILE" ]]; then
  echo "Build config not found: $CONFIG_FILE" >&2
  exit 1
fi
source "$CONFIG_FILE"
PROJECT_DIR="${ANDROID_PROJECT_DIR_OVERRIDE:-$ANDROID_PROJECT_DIR}"
PGYER_UPLOAD_SCRIPT="$SCRIPT_DIR/pgyer/upload_and_print.sh"
BUILD_STARTED_AT="$(date +%s)"
ANDROID_APP="${ANDROID_APP:-student}"
MODULE="${ANDROID_MODULE:-$ANDROID_APP}"
case "$MODULE" in
  student) APP_LABEL="学生端" ;;
  teacher) APP_LABEL="老师端" ;;
  *) APP_LABEL="$MODULE" ;;
esac
if [[ ! "$MODULE" =~ ^[A-Za-z0-9_.-]+$ ]]; then
  echo "Invalid Android module: $MODULE" >&2
  exit 1
fi
ANDROID_BUILD_VARIANT="${ANDROID_BUILD_VARIANT:-test}"
case "$ANDROID_BUILD_VARIANT" in
  test) BUILD_TYPE="debug"; TASK=":${MODULE}:assembleDebug" ;;
  production) BUILD_TYPE="release"; TASK=":${MODULE}:assembleRelease" ;;
  *) echo "Unsupported ANDROID_BUILD_VARIANT: $ANDROID_BUILD_VARIANT. Expected test or production." >&2; exit 1 ;;
esac
GRADLE_JVMARGS="${GRADLE_JVMARGS:--Xmx2048M -Dfile.encoding=UTF-8 -Dkotlin.daemon.jvm.options=-Xmx2048M -XX:+HeapDumpOnOutOfMemoryError}"
DO_CLEAN=false
DO_INSTALL=false

for arg in "$@"; do
  case "$arg" in
    --clean)
      DO_CLEAN=true
      ;;
    --install)
      DO_INSTALL=true
      ;;
    -h|--help)
      sed -n '2,12p' "$0"
      exit 0
      ;;
    *)
      echo "Unknown argument: $arg" >&2
      exit 1
      ;;
  esac
done

if [[ ! -d "$PROJECT_DIR" ]]; then
  echo "Android project not found: $PROJECT_DIR" >&2
  exit 1
fi

cd "$PROJECT_DIR"

GIT_BRANCH="$(git branch --show-current)"
if [[ -z "$GIT_BRANCH" ]]; then
  GIT_BRANCH="detached@$(git rev-parse --short HEAD)"
fi
GIT_RECENT_COMMITS="$(git log -2 --date=format:'%Y-%m-%d %H:%M:%S' --pretty=format:'%h | %ad | %an | %s')"

if [[ ! -x "./gradlew" ]]; then
  echo "gradlew not found or not executable in: $PROJECT_DIR" >&2
  exit 1
fi

if [[ -n "${BUILD_JAVA_HOME:-}" ]]; then
  export JAVA_HOME="$BUILD_JAVA_HOME"
elif [[ -x /usr/libexec/java_home ]]; then
  if /usr/libexec/java_home -v 17 >/dev/null 2>&1; then
    export JAVA_HOME="$(/usr/libexec/java_home -v 17)"
  elif /usr/libexec/java_home -v 11 >/dev/null 2>&1; then
    export JAVA_HOME="$(/usr/libexec/java_home -v 11)"
  fi
fi

if [[ -n "${JAVA_HOME:-}" ]]; then
  export PATH="$JAVA_HOME/bin:$PATH"
fi

echo "Project: $PROJECT_DIR"
echo "Task: $TASK"
echo "Java: $(java -version 2>&1 | head -n 1)"

if [[ "$DO_CLEAN" == true ]]; then
  echo "Cleaning ${MODULE} ${BUILD_TYPE} APK outputs..."
  rm -rf "${MODULE}/build/outputs/apk/${BUILD_TYPE}"
  ./gradlew "-Dorg.gradle.jvmargs=${GRADLE_JVMARGS}" ":${MODULE}:clean"
fi

echo "Building ${MODULE} ${BUILD_TYPE} APK..."
./gradlew "-Dorg.gradle.jvmargs=${GRADLE_JVMARGS}" "$TASK"

APK_PATH="$(
  find "${MODULE}/build/outputs/apk/${BUILD_TYPE}" -type f -name '*.apk' -print \
    | sort \
    | tail -n 1
)"

if [[ -z "$APK_PATH" ]]; then
  echo "Build finished, but no ${BUILD_TYPE} APK was found under ${MODULE}/build/outputs/apk/${BUILD_TYPE}" >&2
  exit 1
fi

APK_ABSOLUTE_PATH="$PROJECT_DIR/$APK_PATH"
BUILD_FINISHED_AT="$(date +%s)"
BUILD_DURATION_SECONDS="$((BUILD_FINISHED_AT - BUILD_STARTED_AT))"
BUILD_DURATION_FORMATTED="$(printf '%02d:%02d:%02d' \
  "$((BUILD_DURATION_SECONDS / 3600))" \
  "$(((BUILD_DURATION_SECONDS % 3600) / 60))" \
  "$((BUILD_DURATION_SECONDS % 60))")"

echo "========================================"
echo "Android ${APP_LABEL}打包成功"
echo "APK 文件：$APK_ABSOLUTE_PATH"
echo "产物目录：$PROJECT_DIR/${MODULE}/build/outputs/apk/${BUILD_TYPE}"
echo "环境：$([[ "$ANDROID_BUILD_VARIANT" == "production" ]] && echo "正式环境（Release）" || echo "测试环境（Debug）")"
echo "总耗时：${BUILD_DURATION_FORMATTED}（${BUILD_DURATION_SECONDS} 秒）"
echo "Git 分支：$GIT_BRANCH"
echo "最近两次提交："
echo "$GIT_RECENT_COMMITS"
echo "========================================"

if [[ ! -f "$PGYER_UPLOAD_SCRIPT" ]]; then
  echo "蒲公英上传脚本不存在：$PGYER_UPLOAD_SCRIPT" >&2
  exit 1
fi

bash "$PGYER_UPLOAD_SCRIPT" "$APK_ABSOLUTE_PATH"

if [[ "$DO_INSTALL" == true ]]; then
  echo "Installing APK..."
  adb install -r "$APK_PATH"
fi
