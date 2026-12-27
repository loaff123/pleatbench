#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export CAPTURE="${CAPTURE:-preview}"
mkdir -p "$CAPTURE"
node cli.mjs --demo
node cli.mjs --json >"$CAPTURE/study.json"
node cli.mjs --verify "$CAPTURE/study.json"
node cli.mjs --csv choice >"$CAPTURE/choice.csv"
node cli.mjs --json jam | sed 's/"metrics":null/"metrics":1e400/' >"$CAPTURE/broken.json"
if node cli.mjs --verify "$CAPTURE/broken.json" >"$CAPTURE/rejection.txt" 2>&1; then exit 1; fi
grep -Fx view "$CAPTURE/rejection.txt"
printf '%s\n' '{"lengths":[2,1,2],"folds":"??","limit":3}' >"$CAPTURE/input.json"
node cli.mjs --demo "$CAPTURE/input.json" | grep -F 'Assignments 2'
node tests/check.mjs "$CAPTURE/timing.json"
node tests/baseline.mjs "$CAPTURE/bench.json" >"$CAPTURE/comparison.json"
cmp comparison.json "$CAPTURE/comparison.json"
if [ "${FULL:-0}" = 1 ];then
 "${PYTHON:-python3}" -B tests/oracle.py >"$CAPTURE/oracle.json"
 cmp oracle.json "$CAPTURE/oracle.json"
fi
if [ "${BROWSER_TESTS:-0}" = 1 ];then node tests/browser.cjs;fi
echo 'Selected checks passed.'
