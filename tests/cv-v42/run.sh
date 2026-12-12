#!/usr/bin/env bash
set -euo pipefail
: "${CV_BASE:?point to an exact prepared checkout of #40}"
node tests/cv-v42/build.mjs
python3 PORTABLE_SERVER.py --root "$CV_BASE/test-results/cv42-build" --port 4280 >/dev/null &
b=$!
python3 PORTABLE_SERVER.py --root test-results/cv42-build --port 4281 >/dev/null &
c=$!
trap 'kill "$b" "$c" 2>/dev/null || true' EXIT
for p in 4280 4281; do
  curl --fail --retry 5 --retry-connrefused --retry-delay 1 --silent "http://127.0.0.1:$p/" >/dev/null
done
if [[ "$1" = motion || "$1" = boxing ]]; then
  node tests/cv-v42/motion.mjs "$1"
else
  node tests/cv-v42/measure.mjs "$@"
fi
