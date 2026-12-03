#!/bin/sh
# Mac에서 콕핏, 더미 업무 서버, 기록기, 근태 앱과 데스크톱 패널을 함께 준비한다.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"
if [ "$(uname -s)" != Darwin ]; then echo '이 실행기는 Mac용입니다.' >&2; exit 1; fi
PYTHON=${PHEWGO_PYTHON:-python3}
for tool in node npm swiftc codex; do
  if ! command -v "$tool" >/dev/null 2>&1; then echo "필요한 실행 도구가 없습니다: $tool" >&2; exit 1; fi
done
test -x desktop/node_modules/.bin/electron || { echo 'desktop 폴더의 npm 의존성이 준비되어 있지 않습니다.' >&2; exit 1; }
test -f desktop/node_modules/@playwright/mcp/cli.js || { echo 'Playwright MCP가 준비되어 있지 않습니다.' >&2; exit 1; }
HCU_DIR=${PHEWGO_HCU_DIR:-"$ROOT/.tools/Hybrid-Computer-Use"}
test -x "$HCU_DIR/artifacts/macos/computer-use" || { echo 'Mac 화면 조작 도구를 준비하고 PHEWGO_HCU_DIR를 지정해 주세요.' >&2; exit 1; }
test -d '/Applications/Google Chrome.app' || { echo 'Google Chrome이 필요합니다.' >&2; exit 1; }
if [ "${1:-}" = --check ]; then echo 'Mac 실행 도구 확인 완료. 실제 실행 때 기록기와 근태 앱을 준비합니다.'; exit 0; fi
RECORDER='desktop/recorder/build/Phew, Go! 기록기.app/Contents/MacOS/PhewGoRecorder'
ATTENDANCE='desktop/demo-apps/attendance/build/스칼라 근태.app/Contents/MacOS/ScalaAttendance'
if [ ! -f "$RECORDER" ] || [ desktop/recorder/main.swift -nt "$RECORDER" ] || [ desktop/recorder/Info.plist -nt "$RECORDER" ]; then sh desktop/recorder/build.sh; fi
if [ ! -f "$ATTENDANCE" ] || [ desktop/demo-apps/attendance/main.swift -nt "$ATTENDANCE" ] || [ desktop/demo-apps/attendance/Info.plist -nt "$ATTENDANCE" ]; then sh desktop/demo-apps/attendance/build.sh; fi
if [ "${1:-}" = --remote ]; then
  API_URL=https://hack2026-team12.pre-skala.com
  "$PYTHON" scripts/register_mac_app.py --api-url "$API_URL" --hcu-dir "$HCU_DIR"
  open "$API_URL"
  echo '서버에 연결했습니다. 콕핏 메뉴의 스킬 앱을 누르면 앱이 열립니다.'
  exit 0
fi
"$PYTHON" -c 'import fastapi, uvicorn, psycopg, boto3' || { echo '이 Python 환경에 app/requirements.txt의 패키지가 필요합니다.' >&2; exit 1; }
"$PYTHON" -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",8781)); s.close()' || { echo '8781 포트가 사용 중입니다. 기존 시연 서버를 종료해 주세요.' >&2; exit 1; }
export PHEWGO_API_URL=http://127.0.0.1:8781
export PHEW_STORE="${PHEW_STORE:-$HOME/Library/Application Support/PhewGoDemo/workspace.json}"
mkdir -p "$(dirname "$PHEW_STORE")"
LOG="$(dirname "$PHEW_STORE")/server.log"
"$PYTHON" -m uvicorn main:app --app-dir app --host 127.0.0.1 --port 8781 >"$LOG" 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT INT TERM
READY=0
for attempt in 1 2 3 4 5 6 7 8 9 10; do
  if curl --fail --silent http://127.0.0.1:8781/healthz >/dev/null; then READY=1; break; fi
  sleep 1
done
if [ "$READY" -ne 1 ]; then echo "서버를 시작하지 못했습니다. 기록: $LOG" >&2; exit 1; fi
"$PYTHON" scripts/register_mac_app.py --api-url "$PHEWGO_API_URL" --hcu-dir "$HCU_DIR"
echo '콕핏 메뉴의 스킬 앱을 누르면 앱이 바로 열립니다.'
echo '처음 시연할 때 기록기와 화면 조작 도구의 손쉬운 사용 권한 및 Chrome 확장 연결을 확인하세요.'
open http://127.0.0.1:8781/
echo '시연 서버 실행 중. 종료하려면 Ctrl C를 누르세요.'
wait "$SERVER_PID"
