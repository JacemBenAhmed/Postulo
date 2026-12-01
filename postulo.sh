#!/usr/bin/env bash
# Postulo: manage the three services (backend, ai-service, frontend).
#
#   ./postulo.sh start      install what's missing, start the 3 services in the background
#   ./postulo.sh stop       stop them
#   ./postulo.sh restart    stop, then start
#   ./postulo.sh status     which ones are running
#   ./postulo.sh logs [svc] follow the logs (all, or backend | ai | frontend)
#   ./postulo.sh setup      only install (npm packages, Python venv, Tectonic)
#
# Windows: run it in Git Bash (bash postulo.sh start). Logs go to .logs/, PIDs to .run/.
# Ports: BACKEND_PORT (4000), AI_SERVICE_PORT (8000), FRONTEND_PORT (5173).

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOGS="$ROOT/.logs"
RUN="$ROOT/.run"
BACKEND_PORT="${BACKEND_PORT:-4000}"
AI_SERVICE_PORT="${AI_SERVICE_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"
SERVICES=(backend ai frontend)

case "$(uname -s)" in MINGW* | MSYS* | CYGWIN*) WIN=1 ;; *) WIN=0 ;; esac
if [ "$WIN" = 1 ]; then VENV_PY="$ROOT/ai-service/.venv/Scripts/python.exe"; else VENV_PY="$ROOT/ai-service/.venv/bin/python"; fi

green() { printf '\033[32m%s\033[0m\n' "$*"; }
yellow() { printf '\033[33m%s\033[0m\n' "$*"; }
red() { printf '\033[31m%s\033[0m\n' "$*"; }
say() { printf '\033[1mpostulo\033[0m  %s\n' "$*"; }

port_of() { case "$1" in backend) echo "$BACKEND_PORT" ;; ai) echo "$AI_SERVICE_PORT" ;; frontend) echo "$FRONTEND_PORT" ;; esac; }
health_url() {
  case "$1" in
    backend) echo "http://127.0.0.1:$BACKEND_PORT/api/health" ;;
    ai) echo "http://127.0.0.1:$AI_SERVICE_PORT/health" ;;
    frontend) echo "http://localhost:$FRONTEND_PORT/" ;;
  esac
}
is_up() { curl -s -o /dev/null -m 2 "$(health_url "$1")"; }

# ---------------------------------------------------------------- setup
find_python() {
  for c in python3 python py; do
    if command -v "$c" >/dev/null 2>&1 && "$c" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then
      echo "$c"
      return 0
    fi
  done
  return 1
}

setup() {
  command -v node >/dev/null || { red "Node.js 22.13+ is required: https://nodejs.org"; exit 1; }
  for svc in backend frontend; do
    if [ ! -d "$ROOT/$svc/node_modules" ]; then
      say "Installing $svc packages…"
      (cd "$ROOT/$svc" && npm install --no-audit --no-fund) || { red "npm install failed in $svc/"; exit 1; }
    fi
  done
  if [ ! -x "$VENV_PY" ]; then
    py="$(find_python)" || { red "Python 3.10+ is required: https://www.python.org/downloads/"; exit 1; }
    say "Creating the ai-service Python environment…"
    (cd "$ROOT/ai-service" && "$py" -m venv .venv && "$VENV_PY" -m pip install -q --disable-pip-version-check -r requirements-dev.txt) ||
      { red "Python setup failed in ai-service/"; exit 1; }
  fi
  if ! ls "$ROOT/backend/tools/tectonic/"tectonic* >/dev/null 2>&1; then
    say "Installing Tectonic (LaTeX engine)…"
    (cd "$ROOT/backend" && npm run setup:latex) || yellow "Tectonic not installed: CVs won't compile until 'npm run setup:latex' in backend/."
  fi
}

# ---------------------------------------------------------------- stop
# Stops a service two ways, so it also catches a copy started by hand:
#   1. the process tree this script started (.run/<svc>.pid)
#   2. whatever listens on the service's port, plus its watcher parent (tsx watch / uvicorn --reload / npm),
#      which would otherwise start it again
stop_port() {
  local port="$1"
  if [ "$WIN" = 1 ]; then
    powershell.exe -NoProfile -Command "
      \$ids = (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).OwningProcess | Sort-Object -Unique
      foreach (\$id in \$ids) {
        \$proc = Get-CimInstance Win32_Process -Filter \"ProcessId=\$id\"
        if (\$proc) {
          \$parent = Get-CimInstance Win32_Process -Filter \"ProcessId=\$(\$proc.ParentProcessId)\"
          if (\$parent -and \$parent.CommandLine -match 'tsx|uvicorn|vite|npm') { taskkill /PID \$parent.ProcessId /T /F | Out-Null }
        }
        taskkill /PID \$id /T /F | Out-Null
      }" >/dev/null 2>&1
  else
    for p in $(lsof -ti "tcp:$port" -sTCP:LISTEN 2>/dev/null); do
      pkill -TERM -P "$(ps -o ppid= -p "$p" | tr -d ' ')" 2>/dev/null
      kill "$p" 2>/dev/null
    done
  fi
}

stop_one() {
  local svc="$1" pidfile pid
  pidfile="$RUN/$svc.pid"
  if [ -f "$pidfile" ]; then
    pid="$(cat "$pidfile")"
    if [ "$WIN" = 1 ]; then
      [ -r "/proc/$pid/winpid" ] && taskkill //PID "$(cat "/proc/$pid/winpid")" //T //F >/dev/null 2>&1
    else
      pkill -TERM -P "$pid" 2>/dev/null
      kill "$pid" 2>/dev/null
    fi
    rm -f "$pidfile"
  fi
  stop_port "$(port_of "$svc")"
}

stop() {
  for svc in "${SERVICES[@]}"; do
    if is_up "$svc" || [ -f "$RUN/$svc.pid" ]; then
      stop_one "$svc"
      say "Stopped $svc"
    fi
  done
  # A killed Vite leaves a lock that blocks the next start.
  is_up frontend || rm -rf "$ROOT/frontend/node_modules/.vite/lock"
}

# ---------------------------------------------------------------- start
start_one() {
  local svc="$1"
  mkdir -p "$LOGS" "$RUN"
  case "$svc" in
    backend)
      (cd "$ROOT/backend" && BACKEND_PORT="$BACKEND_PORT" AI_SERVICE_URL="http://127.0.0.1:$AI_SERVICE_PORT" \
        nohup npm run dev </dev/null >"$LOGS/backend.log" 2>&1 &
        echo $! >"$RUN/backend.pid") ;;
    ai)
      (cd "$ROOT/ai-service" && nohup "$VENV_PY" -m uvicorn app.main:app --reload --host 127.0.0.1 --port "$AI_SERVICE_PORT" \
        </dev/null >"$LOGS/ai.log" 2>&1 &
        echo $! >"$RUN/ai.pid") ;;
    frontend)
      (cd "$ROOT/frontend" && BACKEND_URL="http://127.0.0.1:$BACKEND_PORT" \
        nohup npm run dev -- --port "$FRONTEND_PORT" --strictPort </dev/null >"$LOGS/frontend.log" 2>&1 &
        echo $! >"$RUN/frontend.pid") ;;
  esac
}

start() {
  setup
  local busy=()
  for svc in "${SERVICES[@]}"; do is_up "$svc" && busy+=("$svc"); done
  if [ ${#busy[@]} -gt 0 ]; then
    yellow "Already running: ${busy[*]}. Use './postulo.sh restart' to restart them."
    [ ${#busy[@]} -eq ${#SERVICES[@]} ] && exit 0
  fi
  is_up frontend || rm -rf "$ROOT/frontend/node_modules/.vite/lock"
  for svc in "${SERVICES[@]}"; do
    is_up "$svc" && continue
    start_one "$svc"
    say "Starting $svc on port $(port_of "$svc")…"
  done

  # Wait until each one answers (first start can take a while).
  local failed=()
  for svc in "${SERVICES[@]}"; do
    local ok=0
    for _ in $(seq 1 90); do
      if is_up "$svc"; then ok=1; break; fi
      sleep 1
    done
    if [ "$ok" = 1 ]; then green "  ✓ $svc"; else red "  ✗ $svc did not start, see .logs/$svc.log"; failed+=("$svc"); fi
  done
  if [ ${#failed[@]} -gt 0 ]; then
    red "Some services failed. Last lines:"
    for svc in "${failed[@]}"; do echo "--- $svc"; tail -n 15 "$LOGS/$svc.log" 2>/dev/null; done
    exit 1
  fi
  green "Postulo is running → http://localhost:$FRONTEND_PORT"
  echo "  logs: ./postulo.sh logs     stop: ./postulo.sh stop"
}

status() {
  for svc in "${SERVICES[@]}"; do
    if is_up "$svc"; then green "  ● $svc  up    (port $(port_of "$svc"))"; else red "  ○ $svc  down  (port $(port_of "$svc"))"; fi
  done
}

logs() {
  mkdir -p "$LOGS"
  if [ -n "${1:-}" ]; then
    tail -n 50 -f "$LOGS/$1.log"
  else
    touch "$LOGS"/{backend,ai,frontend}.log
    tail -n 20 -f "$LOGS"/backend.log "$LOGS"/ai.log "$LOGS"/frontend.log
  fi
}

case "${1:-}" in
  start) start ;;
  stop) stop ;;
  restart) stop; sleep 1; start ;;
  status) status ;;
  logs) logs "${2:-}" ;;
  setup) setup && green "Setup complete." ;;
  *)
    sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'
    exit 1 ;;
esac
