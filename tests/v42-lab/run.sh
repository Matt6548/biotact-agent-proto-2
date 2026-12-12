#!/usr/bin/env bash
# Run from repo root after npm ci, npm run prepare:vision and installing Chromium.
# Fetch refs/pull/40/head and refs/pull/41/head when the checkout is shallow.
set -euo pipefail
: "${POSE_FIXTURE_PATH:?Set POSE_FIXTURE_PATH to the pinned public sample_pose.jpg}"
output=${1:?Supply a new directory for aggregate results}
if [[ -e "$output/matched.json" ]]; then
  echo 'Existing evidence found. Choose another output directory.' >&2
  exit 2
fi
mkdir -p "$output"
work=$(mktemp -d /tmp/motion42.XXXXXXXX)
pids=()
cleanup() {
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
  rm -rf "$work"
}
trap cleanup EXIT
port=4270
for profile in control balanced low minimum; do
  source_rev=a5f0c487d5a3ad8ceff5470f76e999a5e03e7b6c
  if [[ "$profile" == control ]]; then source_rev=2c77a8e262d88d11e18ba084116980cb6b7da65e; fi
  root="$work/$profile"
  mkdir -p "$root"
  git archive "$source_rev" | tar -x -C "$root"
  ln -s "$PWD/node_modules" "$root/node_modules"
  cp -r public/models "$root/public/"
  if [[ "$profile" == low || "$profile" == minimum ]]; then
    # Only the temporary Pose adapter in the isolated #41 build pins the tier.
    python3 - "$root/src/main.js" "$profile" <<'PY'
from pathlib import Path
import sys
source = Path(sys.argv[1])
text = source.read_text()
index = {"low": 2, "minimum": 3}[sys.argv[2]]
anchor = "  candleRenderer.setActive(!document.hidden);"
assert text.count(anchor) == 1
source.write_text(text.replace(anchor, f"""  if (!handFieldMode && candleRenderer.trackingBudget?.active) {{
    candleRenderer.trackingBudget.index = {index};
    candleRenderer.resize();
  }}
{anchor}"""))
PY
  fi
  (cd "$root" && npm run build >"$work/$profile.build.log") || {
    cat "$work/$profile.build.log" >&2
    exit 2
  }
  python3 "$root/PORTABLE_SERVER.py" --root "$root/dist" --host 127.0.0.1 --port "$port" >"$work/$profile.server.log" 2>&1 &
  pids+=("$!")
  for _ in {1..40}; do
    if ! kill -0 "${pids[-1]}" 2>/dev/null; then
      cat "$work/$profile.server.log" >&2
      exit 2
    fi
    if curl --silent --fail --noproxy '*' "http://127.0.0.1:$port/" -o "$work/$profile.index" &&
       cmp -s "$work/$profile.index" "$root/dist/index.html"; then break; fi
    sleep 0.25
  done
  cmp "$work/$profile.index" "$root/dist/index.html"
  kill -0 "${pids[-1]}"
  port=$((port+1))
done
node tests/v42-lab/measure.mjs "$output"
