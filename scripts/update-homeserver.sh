#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/share-photo}"
APP_USER="${APP_USER:-share-photo}"
SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

sudo rsync -a --delete \
  --exclude ".git" \
  --exclude ".env" \
  --exclude "node_modules" \
  --exclude "uploads" \
  "$SOURCE_DIR/" "$APP_DIR/"

sudo chown -R "$APP_USER:$APP_USER" "$APP_DIR"
sudo -u "$APP_USER" env HOME="$APP_DIR" bash -lc "cd '$APP_DIR' && npm ci --omit=dev"
sudo systemctl restart share-photo.service

echo "Share Photo updated and restarted."
