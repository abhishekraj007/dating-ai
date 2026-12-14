#!/usr/bin/env bash
# Push dev and merge it into main.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "error: not a git repository" >&2
  exit 1
fi

if [[ -n "$(git status --porcelain)" ]]; then
  echo "error: working tree is dirty — commit or stash first" >&2
  git status --short
  exit 1
fi

CURRENT_BRANCH="$(git branch --show-current)"
if [[ "$CURRENT_BRANCH" != "dev" ]]; then
  echo "error: checkout dev first (currently on '$CURRENT_BRANCH')" >&2
  exit 1
fi

echo "→ Pushing dev..."
git push origin dev

echo "→ Updating main..."
git fetch origin main
git checkout main
git pull origin main

echo "→ Merging dev into main..."
git merge dev -m "Merge branch 'dev' into main"

echo "→ Pushing main..."
git push origin main

echo "→ Returning to dev..."
git checkout dev

echo "✓ dev pushed and merged into main"
git log -1 --oneline origin/main
git log -1 --oneline origin/dev
