#!/bin/zsh
# Ship from the Mac: ./deploy/ship.sh "what changed"
# Commits, pushes (GitHub Actions deploys). If there's no GitHub remote yet, deploys directly.
set -e
cd "$(dirname "$0")/.."
for f in web/core/*.js web/apps/*/*.js web/sw.js; do node --check "$f"; done
node tools/release.mjs
git add -A && git commit -m "${1:-Update}" || true
if git remote get-url origin >/dev/null 2>&1; then git push origin HEAD:main; else npx firebase-tools deploy --only hosting --project reids-brain-app; fi
