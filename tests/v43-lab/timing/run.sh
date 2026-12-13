#!/usr/bin/env bash
set -euo pipefail
# Linux / Git Bash. Run from checkout root, after npm ci.
base=83550f714cbe6b76102d888f50927bc102dc732e
root=$(pwd -P)
lab="$root/tests/v43-lab/timing"
case "${1:-}" in
  1) order=(control diagnostic source bounded) ;;
  2) order=(diagnostic bounded source control) ;;
  3) order=(bounded source control diagnostic) ;;
  *) echo "Usage: bash tests/v43-lab/timing/run.sh {1|2|3} NEW_OUT"; exit 2 ;;
esac
mkdir "${2:?fresh output directory}"
out=$(cd "$2" && pwd -P)
sandbox=$(mktemp -d)
pid=''
cleanup() {
  if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" || true; pid=''; fi
}
trap 'cleanup; rm -rf "$sandbox"' EXIT
git archive "$base" | tar -x -C "$sandbox"
for f in package.json package-lock.json; do cmp "$f" "$sandbox/$f"; done
ln -s "$root/node_modules" "$sandbox/node_modules"
mkdir -p "$sandbox/tests/v43-lab"
cp -R "$lab" "$sandbox/tests/v43-lab/"
if [[ -f public/models/pose_landmarker_lite.task ]]; then
  mkdir -p "$sandbox/public/models"
  cp public/models/pose_landmarker_lite.task "$sandbox/public/models/"
fi
if [[ -z "${POSE_FIXTURE_PATH:-}" ]]; then
  export POSE_FIXTURE_PATH="$sandbox/pose.jpg"
  curl --retry 2 -fsS --max-time 60 https://raw.githubusercontent.com/google-ai-edge/mediapipe-samples/b74eeb6d4952d97f244e03fefe4513637e59210f/examples/pose_landmarker/android/app/src/main/assets/sample_pose.jpg -o "$POSE_FIXTURE_PATH"
else
  export POSE_FIXTURE_PATH="$(realpath "$POSE_FIXTURE_PATH")"
fi
echo "V43_BASE $base V43_ORDER ${order[*]}"
export V42_CANDIDATE=1 V42_TIER=minimum
cd "$sandbox"
touch .lab-archive
npm run prepare:vision
status=0
for variant in "${order[@]}"; do
  echo "V43_START $variant"
  # Restore the exact frozen files even after a failed previous experiment.
  git -C "$root" archive "$base" src tests/v42-lab | tar -x
  node tests/v43-lab/timing/prepare.mjs "$variant"
  if [[ "$variant" != control ]]; then
    if ! node tests/v43-lab/timing/probe.mjs "$variant"; then status=1; fi
  fi
  ./node_modules/.bin/vite build
  python3 PORTABLE_SERVER.py --root dist --host 127.0.0.1 --port 4270 >server.log 2>&1 &
  pid=$!
  curl --retry 6 --retry-connrefused -fsS http://127.0.0.1:4270/ -o /dev/null
  kill -0 "$pid" || { cat server.log; exit 1; }
  if ! node tests/v42-lab/measure.mjs "$out/$variant"; then status=1; fi
  cleanup
done
node tests/v43-lab/timing/compare.mjs "$out"
exit "$status"
