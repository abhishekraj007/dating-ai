#!/usr/bin/env bash
# Push dev and merge it into main via GitHub pull request.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "error: not a git repository" >&2
  exit 1
fi

if ! command -v gh >/dev/null 2>&1; then
  echo "error: GitHub CLI (gh) is required" >&2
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

echo "→ Checking origin/main..."
git fetch origin main

if git merge-base --is-ancestor dev origin/main; then
  echo "→ origin/main already includes dev; syncing local main..."
  git branch -f main origin/main
  echo "✓ main and dev are up to date"
  git log -1 --oneline origin/main
  git log -1 --oneline origin/dev
  exit 0
fi

PR_URL="$(gh pr list --base main --head dev --state open --json url --jq '.[0].url')"
if [[ -z "$PR_URL" ]]; then
  echo "→ Creating PR from dev into main..."
  PR_URL="$(gh pr create --base main --head dev --title "Merge dev into main" --body "Merge latest changes from dev into main.")"
fi

echo "→ Merging PR: $PR_URL"
gh pr merge "$PR_URL" --merge

echo "→ Syncing local main with origin/main..."
git fetch origin main
git branch -f main origin/main

echo "✓ dev pushed and merged into main via PR"
git log -1 --oneline origin/main
git log -1 --oneline origin/dev
