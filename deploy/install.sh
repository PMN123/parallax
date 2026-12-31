#!/bin/sh
# Offline preflight. Tests create and remove isolated local checkpoints.
set -eu
[ "$#" -eq 0 ] || { echo 'Usage: sh deploy/install.sh' >&2; exit 2; }
CDPATH='' cd "$(dirname "$0")/.."

if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)'; then
    echo 'Parallax requires Node.js 22 or newer on PATH.' >&2
    exit 1
fi
for file in server.mjs gateway.mjs feed.mjs Parallax.html data/demo.csv data/observations.csv data/recorded.csv data/nasa-4851.jpg src/bench.mjs \
    src/watchlist.mjs data/watchlist.json data/first-nine.csv evidence/replay.json tools/replay.mjs tools/proof.mjs \
    test/agent.test.mjs test/gateway.test.mjs test/server.test.mjs test/benchmark.test.mjs test/replay.test.mjs test/feed.test.mjs \
    web/tour.html index.html evidence/walkthrough.mp4 evidence/walkthrough.srt evidence/walkthrough.vtt evidence/poster.jpg \
    evidence/sprite.json test/receipt.test.mjs
do
    [ -f "$file" ] && [ -s "$file" ] || { echo "Missing or empty file: $file" >&2; exit 1; }
done
# The server suite checks both generated HTML files against their sources.
exec node --test --test-concurrency=1 test/*.test.mjs
