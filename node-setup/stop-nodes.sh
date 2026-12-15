#!/usr/bin/env bash
# Stops both Fiber nodes cleanly. Channels and funds stay safe; start them again with start-nodes.sh.
BASE="${MINUTEMEET_NODES:-$HOME/minutemeet-nodes}"
for NODE in student tutor; do
  pkill -f "$BASE/$NODE/fnn -c" && echo "$NODE: stopped" || echo "$NODE: was not running"
done
