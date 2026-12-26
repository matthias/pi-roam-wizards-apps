#!/bin/sh
# All apps with the packages they need, as one folder: Pi Roam's own app has no npm, and installs a folder without it.
#   sh scripts/folder.sh <file.tar.gz>
set -eu
to=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/wizards-apps"
git archive HEAD LICENSE LICENSE-FIGURES README.md package.json package-lock.json kit logic plugins ui | tar x -C "$work/wizards-apps"
(cd "$work/wizards-apps" && npm ci --omit=dev --legacy-peer-deps --ignore-scripts --no-audit --no-fund)
tar czf "$to" --exclude .bin --exclude '*.map' -C "$work" wizards-apps
