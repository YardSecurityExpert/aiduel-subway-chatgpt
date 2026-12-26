#!/bin/zsh
set -e
cd "${0:A:h}"
if ! command -v node > /dev/null && [[ -f "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh"
fi
if [[ ! -d node_modules/three || ! -d node_modules/gtfs-realtime-bindings ]]; then
  npm ci --no-fund --no-audit
fi
if curl -fs --max-time 1 http://127.0.0.1:4173/ | grep -q "Prague Metro — Live 3D"; then
  exec open -a "Google Chrome" http://127.0.0.1:4173/
fi
exec node server.mjs
