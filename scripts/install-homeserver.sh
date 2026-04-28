#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/share-photo}"
APP_USER="${APP_USER:-share-photo}"
ENV_FILE="${ENV_FILE:-/etc/share-photo.env}"
SERVICE_FILE="/etc/systemd/system/share-photo.service"
SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is required. Install Node.js first, then rerun this script." >&2
  exit 1
fi
NODE_BIN="$(command -v node)"

if ! command -v npm >/dev/null 2>&1; then
  echo "npm is required. Install npm first, then rerun this script." >&2
  exit 1
fi

if ! command -v rsync >/dev/null 2>&1; then
  echo "rsync is required. Install rsync first, then rerun this script." >&2
  exit 1
fi

if ! id "$APP_USER" >/dev/null 2>&1; then
  sudo useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
fi

sudo mkdir -p "$APP_DIR" "$APP_DIR/uploads"

sudo rsync -a --delete \
  --exclude ".git" \
  --exclude ".env" \
  --exclude "node_modules" \
  --exclude "uploads" \
  "$SOURCE_DIR/" "$APP_DIR/"

sudo chown -R "$APP_USER:$APP_USER" "$APP_DIR"

if [ ! -f "$ENV_FILE" ]; then
  sudo install -m 0644 "$SOURCE_DIR/deploy/share-photo.env.example" "$ENV_FILE"
fi

TMP_SERVICE="$(mktemp)"
sed \
  -e "s#^User=.*#User=$APP_USER#" \
  -e "s#^Group=.*#Group=$APP_USER#" \
  -e "s#^WorkingDirectory=.*#WorkingDirectory=$APP_DIR#" \
  -e "s#^ExecStart=.*#ExecStart=$NODE_BIN server/index.js#" \
  -e "s#^ReadWritePaths=.*#ReadWritePaths=$APP_DIR/uploads#" \
  "$SOURCE_DIR/deploy/share-photo.service" > "$TMP_SERVICE"
sudo install -m 0644 "$TMP_SERVICE" "$SERVICE_FILE"
rm -f "$TMP_SERVICE"

sudo -u "$APP_USER" env HOME="$APP_DIR" bash -lc "cd '$APP_DIR' && npm ci --omit=dev"

sudo systemctl daemon-reload
sudo systemctl enable share-photo.service
sudo systemctl restart share-photo.service

echo "Share Photo installed."
echo "Service: sudo systemctl status share-photo.service"
echo "Logs:    sudo journalctl -u share-photo.service -f"
echo "Env:     $ENV_FILE"
