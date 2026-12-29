#!/bin/sh
# Copy new Substack posts to the site and publish them.
# Runs from Henry's computer: Substack refuses requests from GitHub's servers.
set -e
cd "$(dirname "$0")/.."
if [ "$(git branch --show-current)" != "main" ]; then
  echo "Switch to the main branch first." >&2
  exit 1
fi
git pull --quiet --rebase --autostash
python3 scripts/sync_essays.py
git add essays writings
if git diff --cached --quiet -- essays writings; then
  exit 0
fi
git commit --quiet -m "feat: sync essays from Substack" -- essays writings
git push --quiet
echo "Published. The site updates in a minute or two."
