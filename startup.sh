#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
APP_PORT=${XRAY_PORT:-8080}

is_xray() {
  curl -fsS --max-time 2 "http://127.0.0.1:$1/" 2>/dev/null | grep -Fqi "X-Ray by Looplet"
}

if is_xray "$APP_PORT"; then
  exit 0
fi

# In a shared workspace, 8080 may already serve another app. Keep that app
# untouched and use the documented local fallback only when no port was set.
if [ -z "${XRAY_PORT:-}" ] && curl -sS --max-time 2 "http://127.0.0.1:$APP_PORT/" >/dev/null 2>&1; then
  APP_PORT=8083
  if is_xray "$APP_PORT"; then
    exit 0
  fi
fi

if curl -sS --max-time 2 "http://127.0.0.1:$APP_PORT/" >/dev/null 2>&1; then
  echo "Port $APP_PORT is already in use by another service; set XRAY_PORT to a free port." >&2
  exit 1
fi

cd "$ROOT"
npm run dev -- --port "$APP_PORT" --strictPort >>"${TMPDIR:-/tmp}/xray-app-startup.log" 2>&1 &
