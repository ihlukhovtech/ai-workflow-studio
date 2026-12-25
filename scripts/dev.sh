#!/usr/bin/env bash
# Starts the studio for local work: the backend on the first free port from 8080, then Vite pointed at it.
# Ctrl+C stops both. Ports 8081 and 5174 are skipped: the e2e tests own them (ui/e2e/README.md).
# Start ports: STUDIO_PORT (default 8080), UI_PORT (default 5173).
set -euo pipefail
cd "$(dirname "$0")/.."

# Busy on any address: Vite listens on ::1, Spring on all of them.
busy() {
  if command -v lsof >/dev/null; then lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; return; fi
  (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null || (exec 3<>"/dev/tcp/::1/$1") 2>/dev/null
}

# First free port from $1, skipping $2. Gives up after 20 tries.
free_port() {
  local port=$1 skip=$2
  for _ in $(seq 20); do
    if [ "$port" != "$skip" ] && ! busy "$port"; then echo "$port"; return; fi
    port=$((port + 1))
  done
  echo "No free port from $1 to $port" >&2
  return 1
}

api=$(free_port "${STUDIO_PORT:-8080}" 8081)
ui=$(free_port "${UI_PORT:-5173}" 5174)
[ "$api" = "${STUDIO_PORT:-8080}" ] || echo "Port ${STUDIO_PORT:-8080} is busy: the backend takes $api."

# On exit stop the backend too: kill 0 reaches every process of this script, the forked JVM included.
trap 'trap - EXIT; kill 0 2>/dev/null' EXIT INT TERM

./mvnw -B -q -ntp spring-boot:run -Dspring-boot.run.arguments="--server.port=$api" &

echo "Waiting for the backend on :$api ..."
for _ in $(seq 120); do
  if curl -fsS "http://localhost:$api/actuator/health" >/dev/null 2>&1; then break; fi
  sleep 1
done
curl -fsS "http://localhost:$api/actuator/health" >/dev/null || { echo "The backend did not start on :$api" >&2; exit 1; }

echo "Backend: http://localhost:$api   Studio: http://localhost:$ui"
cd ui
# --bypass-lock: Vite refuses a second dev server of this project, even on another port.
STUDIO_API="http://localhost:$api" npx vite --port "$ui" --strictPort --bypass-lock
