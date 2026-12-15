#!/usr/bin/env bash
set -euo pipefail
case "${1:-}" in
  1) order=(original callback wake) ;;
  2) order=(callback wake original) ;;
  3) order=(wake original callback) ;;
  proof) order=() ;;
  *) echo "Usage: bash tests/bosh-v45-pose/run.sh {1|2|3|proof} NEW_OUT"; exit 2 ;;
esac
mkdir "${2:?new output directory}"
out=$(realpath "$2")
root=$(pwd -P)
lab=tests/bosh-v45-pose
box=$(mktemp -d)
pid=''
cleanup(){
  if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" || true; fi
  rm -rf -- "$box"
}
trap cleanup EXIT
git archive HEAD | tar -x -C "$box"
mkdir -p "$box/$lab" "$box/public/models"
cp "$lab"/*.mjs "$box/$lab/"
ln -s "$root/node_modules" "$box/node_modules"
if [[ -s public/models/pose_landmarker_lite.task ]]; then cp public/models/pose_landmarker_lite.task "$box/public/models/"; fi
if [[ -z "${POSE_FIXTURE_PATH:-}" ]]; then
  export POSE_FIXTURE_PATH="$box/pose.jpg"
  curl --retry 2 -fsS --max-time 60 https://raw.githubusercontent.com/google-ai-edge/mediapipe-samples/b74eeb6d4952d97f244e03fefe4513637e59210f/examples/pose_landmarker/android/app/src/main/assets/sample_pose.jpg -o "$POSE_FIXTURE_PATH"
else
  export POSE_FIXTURE_PATH="$(realpath "$POSE_FIXTURE_PATH")"
fi
test "$(git hash-object "$POSE_FIXTURE_PATH")" = 69a5241ecb9d326ba7c71573f5b4fc14b12e9ca7
echo "V45_HEAD $(git rev-parse HEAD) BLOCK $1 ORDER ${order[*]} NODE $(node -v)"
sha256sum "$lab"/*.mjs src/vision/{pose-tracker,pose-worker}.js tests/bosh-v44-frame-source/{verified-tracker,verdict}.mjs
cd "$box"
touch .v45-experiment
node "$lab/prepare.mjs"
npm run build
python3 PORTABLE_SERVER.py --root dist --host 127.0.0.1 --port 4270 >server.log 2>&1 &
pid=$!
curl --retry 5 --retry-connrefused -fsS http://127.0.0.1:4270/ -o /dev/null
kill -0 "$pid" || { cat server.log; exit 1; }
export V42_CANDIDATE=1 V42_TIER=minimum
status=0
for arm in callback wake; do
  ARM=$arm MARKED=1 node tests/v42-lab/measure.mjs "$out/check-$arm" || status=1
done
if [[ "$1" == proof ]]; then exit "$status"; fi
for arm in "${order[@]}"; do
  ARM=$arm MARKED=0 node tests/v42-lab/measure.mjs "$out/$arm" || status=1
done
node "$lab/compare.mjs" "$out" "$1"
exit "$status"
