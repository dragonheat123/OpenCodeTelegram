#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROJECT_NAME="$(basename "$PROJECT_ROOT")"
OUTPUT_ROOT="${OPENSHELL_OUTPUT_ROOT:-$HOME/Documents/AgentOutput}"
TARGET_DIR="${OPENSHELL_TARGET_DIR:-$OUTPUT_ROOT/$PROJECT_NAME}"

mkdir -p "$TARGET_DIR"

if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete \
    --exclude ".git" \
    --exclude "node_modules" \
    --exclude ".DS_Store" \
    --exclude ".env" \
    "$PROJECT_ROOT/" "$TARGET_DIR/"
else
  cp -R "$PROJECT_ROOT/." "$TARGET_DIR/"
  rm -rf "$TARGET_DIR/node_modules" "$TARGET_DIR/.git"
fi

echo "Synced project to: $TARGET_DIR"
echo "OpenShell trusted workspace path is /sandbox."
echo "When prompted inside OpenShell, trust /sandbox."

cd "$TARGET_DIR"

if [[ "${1:-}" == "--no-launch" ]]; then
  echo "Skip launch requested (--no-launch)."
  echo "Run manually: cd \"$TARGET_DIR\" && openshell sandbox create -- opencode"
  exit 0
fi

if ! command -v openshell >/dev/null 2>&1; then
  echo "openshell CLI not found. Install first:" >&2
  echo "  curl -LsSf https://raw.githubusercontent.com/NVIDIA/OpenShell/main/install.sh | sh" >&2
  echo "Then run: cd \"$TARGET_DIR\" && openshell sandbox create -- opencode" >&2
  exit 1
fi

exec openshell sandbox create -- opencode
