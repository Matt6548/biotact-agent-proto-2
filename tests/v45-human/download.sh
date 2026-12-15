#!/usr/bin/env bash
set -euo pipefail
mkdir "${1:?new input directory}"
for path in 0/0a/Karate,_Choku_zuki,_prednji_plan.webm 5/57/Karate,_Djaku_zuki,_prednji_plan.webm; do
  curl --retry 3 --max-time 90 -fsSL -A 'SvechaLocalTest/1.0 (https://github.com/Matt6548/biotact-agent-proto-2)' \
    "https://upload.wikimedia.org/wikipedia/commons/$path" -o "$1/${path##*/}"
done
