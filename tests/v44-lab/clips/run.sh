#!/usr/bin/env bash
set -euo pipefail
export CLIP_PORT=${CLIP_PORT:-4294}
baseline=55c14fc52f27afa39e032a8a720d857ffb78d3de
mkdir -p test-results/clip44-base
git archive "$baseline" src tests/v43-lab/timing/gate.mjs | tar -x -C test-results/clip44-base
node tests/v44-lab/clips/build.mjs
python3 PORTABLE_SERVER.py --root test-results/clip44-build --port "$CLIP_PORT" > test-results/clip44-server.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..20}; do
  curl -fs "http://127.0.0.1:$CLIP_PORT/" -o /dev/null && break
  sleep .2
done
kill -0 "$pid"
node tests/v44-lab/clips/check.mjs "$1" "$2"
