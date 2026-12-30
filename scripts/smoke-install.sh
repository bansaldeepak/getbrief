#!/usr/bin/env bash
# Installs the committed HEAD of this checkout with install.sh into a temporary home, then shares
# an item from one repo and reads it from another. Your real home is not touched.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# install.sh installs a branch or tag, but CI checks out a detached commit. Clone it and name one.
git clone --quiet --no-local "$ROOT" "$TMP/source"
git -C "$TMP/source" switch --quiet -c smoke

export HOME="$TMP/home"
unset BRIEF_HOME BRIEF_BIN_DIR
mkdir -p "$HOME"
BRIEF_REPO="file://$TMP/source" BRIEF_REF=smoke bash "$TMP/source/scripts/install.sh"
export PATH="$HOME/.local/bin:$PATH"

[ "$(command -v brief)" = "$HOME/.local/bin/brief" ]
[ "$(git -C "$HOME/.brief/cli" rev-parse HEAD)" = "$(git -C "$TMP/source" rev-parse HEAD)" ]

brief install
for repo in api web; do
  git init --quiet "$TMP/$repo"
  (cd "$TMP/$repo" && brief init --scope=local --non-interactive && brief project join shop --role="$repo")
done

(cd "$TMP/api" && brief project share decision "Use UTC dates" --body="All dates are UTC.")
found="$(cd "$TMP/web" && brief project search "UTC")"
echo "$found"
grep -q "Use UTC dates" <<<"$found"

echo "Smoke install passed"
