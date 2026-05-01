#!/usr/bin/env bash
# Run backend (Socket.IO + Express on PORT, default 3000) and frontend (Vite) together.
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

for dir in backend frontend; do
  if [[ ! -d "$dir/node_modules" ]]; then
    echo "Missing $dir/node_modules — run: (cd $dir && npm install)"
    exit 1
  fi
done

pids=()
cleanup() {
  local s=$?
  for pid in "${pids[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
  exit "$s"
}
trap cleanup INT TERM EXIT

echo "Starting backend (npm run dev in backend/) and frontend (npm run dev in frontend/)…"
echo "Press Ctrl+C to stop both."
(cd "$ROOT/backend" && npm run dev) & pids+=($!)
(cd "$ROOT/frontend" && npm run dev) & pids+=($!)
wait
