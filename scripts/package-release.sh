#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"
PACKAGE_NAME="share-photo.tar.gz"

mkdir -p "$DIST_DIR"
rm -f "$DIST_DIR/$PACKAGE_NAME"

tar \
  --exclude "./.git" \
  --exclude "./.env" \
  --exclude "./dist" \
  --exclude "./node_modules" \
  --exclude "./uploads" \
  -czf "$DIST_DIR/$PACKAGE_NAME" \
  -C "$ROOT_DIR" \
  .

echo "$DIST_DIR/$PACKAGE_NAME"
