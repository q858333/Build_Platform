#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_PATH="${1:-}"
SECRETS_FILE="$SCRIPT_DIR/../../config/secrets.env"

if [[ -z "$APP_PATH" || ! -f "$APP_PATH" ]]; then
  echo "蒲公英上传失败：安装包不存在：$APP_PATH" >&2
  exit 1
fi

if [[ ! -f "$SECRETS_FILE" ]]; then
  echo "蒲公英上传失败：密钥配置文件不存在：$SECRETS_FILE" >&2
  exit 1
fi
source "$SECRETS_FILE"
if [[ -z "${PGYER_API_KEY:-}" ]]; then
  echo "蒲公英上传失败：请先在 config/secrets.env 配置 PGYER_API_KEY。" >&2
  exit 1
fi

echo "开始上传安装包到蒲公英（公开安装）..."
UPLOAD_OUTPUT="$(bash "$SCRIPT_DIR/pgyer_upload.sh" -k "$PGYER_API_KEY" -t 1 -j "$APP_PATH")"
echo "$UPLOAD_OUTPUT"

PGYER_RESULT="$(printf '%s\n' "$UPLOAD_OUTPUT" | python3 -c '
import json, sys
result = None
for line in sys.stdin:
    try:
        value = json.loads(line)
        if isinstance(value, dict) and value.get("code") == 0:
            result = value
    except Exception:
        pass
if result is None:
    raise SystemExit(1)
data = result.get("data", {})
shortcut = data.get("buildShortcutUrl", "")
print("https://www.pgyer.com/" + shortcut if shortcut else "")
print(data.get("buildQRCodeURL", ""))
')" || {
  echo "蒲公英上传完成，但无法解析下载地址和二维码。" >&2
  exit 1
}

PGYER_DOWNLOAD_URL="$(printf '%s\n' "$PGYER_RESULT" | sed -n '1p')"
PGYER_QR_CODE_URL="$(printf '%s\n' "$PGYER_RESULT" | sed -n '2p')"

echo "========================================"
echo "蒲公英上传成功"
echo "下载地址：$PGYER_DOWNLOAD_URL"
echo "二维码地址：$PGYER_QR_CODE_URL"
echo "PGYER_DOWNLOAD_URL=$PGYER_DOWNLOAD_URL"
echo "PGYER_QR_CODE_URL=$PGYER_QR_CODE_URL"
echo "========================================"
