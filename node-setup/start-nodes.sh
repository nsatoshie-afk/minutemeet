#!/usr/bin/env bash
# Starts both Fiber nodes in the background. Logs go to <node>/node.log.
# The password locks the node keys on disk. Pick one, write it down, and use the same one every time.
# Don't share the password or the keys with anyone (Claude included).
set -euo pipefail
BASE="${MINUTEMEET_NODES:-$HOME/minutemeet-nodes}"
if [ -z "${FIBER_SECRET_KEY_PASSWORD:-}" ]; then
  read -rsp "Node key password (same one every time): " FIBER_SECRET_KEY_PASSWORD
  echo
fi
export FIBER_SECRET_KEY_PASSWORD
for NODE in student tutor; do
  if pgrep -f "$BASE/$NODE/fnn -c" >/dev/null; then
    echo "$NODE: already running."
    continue
  fi
  (cd "$BASE/$NODE" && RUST_LOG=info nohup "$BASE/$NODE/fnn" -c config.yml -d . > node.log 2>&1 &)
  echo "$NODE: starting (log: $BASE/$NODE/node.log)"
done
sleep 8
for NODE in student tutor; do
  if pgrep -f "$BASE/$NODE/fnn -c" >/dev/null; then echo "$NODE: running"; else echo "$NODE: NOT running. Last log lines:"; tail -n 15 "$BASE/$NODE/node.log"; fi
done
