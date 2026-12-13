#!/usr/bin/env bash
set -euo pipefail
node tests/v43-lab/clips/build.mjs
python3 PORTABLE_SERVER.py --root test-results/v43-clips --port 4291 > /tmp/clip43-server.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
curl --retry 4 --retry-connrefused -fsS http://127.0.0.1:4291/ -o /dev/null
kill -0 "$pid"
node tests/v43-lab/clips/check.mjs "$1" "$2"
