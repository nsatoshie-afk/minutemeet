#!/usr/bin/env bash
# Makes two Fiber testnet nodes on this PC: "student" and "tutor".
# Run once, after downloading fnn into ~/minutemeet-nodes:   bash node-setup/setup-nodes.sh
# What it does:
#   - makes ~/minutemeet-nodes/student and ~/minutemeet-nodes/tutor, each with fnn, fnn-cli and the testnet config
#   - makes a new random private key for each node in <node>/ckb/key (the key never leaves this PC)
#   - moves the tutor node to ports 8237 (RPC) and 8238 (P2P) so both can run side by side
set -euo pipefail
BASE="${MINUTEMEET_NODES:-$HOME/minutemeet-nodes}"
cd "$BASE" || { echo "Folder $BASE not found. Do the download step first."; exit 1; }
[ -x ./fnn ] || { echo "fnn not found in $BASE. Do the download step first."; exit 1; }
command -v openssl >/dev/null || { echo "openssl is missing. Run: sudo apt install -y openssl"; exit 1; }

for NODE in student tutor; do
  mkdir -p "$NODE/ckb"
  cp -f fnn fnn-cli "$NODE/"
  [ -f "$NODE/config.yml" ] || cp config/testnet/config.yml "$NODE/config.yml"
  if [ -f "$NODE/ckb/key" ]; then
    echo "$NODE: already has a key, keeping it."
  else
    openssl rand -hex 32 > "$NODE/ckb/key"
    chmod 600 "$NODE/ckb/key"
    echo "$NODE: new private key made (it stays on this PC, never share it)."
  fi
done

# Tutor node: P2P on 8238, RPC on 8237 (student keeps the defaults 8228 / 8227)
sed -i 's|/ip4/0.0.0.0/tcp/8228|/ip4/127.0.0.1/tcp/8238|' tutor/config.yml
sed -i 's|127.0.0.1:8227|127.0.0.1:8237|' tutor/config.yml

echo
echo "Tutor ports now:"
grep -nE '8237|8238' tutor/config.yml
echo
echo "Done. Next: start the nodes with   bash node-setup/start-nodes.sh"
