#!/bin/bash
# Queue of renders: scripts/studio/run.sh <script.py> <samples> "<names>" "<names>" ...   three at once, four threads each, in the background.
# Finished pictures are in scripts/studio/out/; convert them with cut.mjs (sprites) or develop.mjs (props, products).
cd "$(dirname "$0")/../.."; mkdir -p scripts/studio/out/log; job=$1; n=$2; shift 2
export job n
printf '%s\n' "$@" | nohup xargs -P 3 -I{} sh -c 'nice -n 15 blender -b --factory-startup --python scripts/studio/$job -- --only "{}" --samples $n --threads 4 2>&1 | grep -E "SHOT|Error|line" >> scripts/studio/out/log/$job.log' > /dev/null 2>&1 &
