#!/bin/sh
# 布局编辑器回归：起开发服务器 + 无头 Chrome，跑 5 套交互断言。
# 必须走 dev server：生产构建会剥离 window.__storeEditor 调试钩子。
set -u

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
BASE_URL=${BASE_URL:-http://localhost:5199}
CDP_PORT=${CDP_PORT:-9333}
STORE=${STORE:-长沙黄兴广场沃尔玛侧街店}
CHROME=${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}
HTTP_PORT=${BASE_URL##*:}

cd "$ROOT" || exit 1
PROFILE=$(mktemp -d)
VITE_PID=""
CHROME_PID=""

cleanup() {
  [ -n "$CHROME_PID" ] && kill "$CHROME_PID" 2>/dev/null
  [ -n "$VITE_PID" ] && kill "$VITE_PID" 2>/dev/null
  # Chrome 退出时会异步写盘，稍等再删，删不掉也不影响结果。
  sleep 1
  rm -rf "$PROFILE" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "启动开发服务器 $BASE_URL"
npm run dev -- --port "$HTTP_PORT" --strictPort --bypass-lock > /tmp/dsh-test-vite.log 2>&1 &
VITE_PID=$!
for _ in $(seq 1 60); do
  curl -sf "$BASE_URL/" > /dev/null 2>&1 && break
  sleep 0.5
done
curl -sf "$BASE_URL/" > /dev/null 2>&1 || { echo "开发服务器未就绪，见 /tmp/dsh-test-vite.log"; exit 1; }

echo "启动无头 Chrome（CDP $CDP_PORT）"
"$CHROME" --headless=new --user-data-dir="$PROFILE" --no-first-run --no-default-browser-check \
  --enable-unsafe-swiftshader --window-size=1440,1000 \
  --remote-debugging-port="$CDP_PORT" about:blank > /tmp/dsh-test-chrome.log 2>&1 &
CHROME_PID=$!
for _ in $(seq 1 40); do
  curl -sf "http://127.0.0.1:$CDP_PORT/json/version" > /dev/null 2>&1 && break
  sleep 0.25
done

FAILED=0
for suite in 01-drag-and-snap 02-collision-and-undo 03-experience 04-height-and-align 05-multi-select 06-safety-and-distribute 07-angle-and-reuse 08-page-smoke; do
  echo ""
  echo "───── $suite"
  CDP_PORT=$CDP_PORT BASE_URL=$BASE_URL STORE=$STORE node tests/regression/open-page.mjs > /dev/null || true
  sleep 1
  # 单套超时看门狗：个别用例（如双指手势）偶发卡在 CDP 事件上，
  # macOS 没有 timeout，用 sleep + kill 兜底，避免整套回归无限挂起。
  CDP_PORT=$CDP_PORT BASE_URL=$BASE_URL STORE=$STORE node "tests/regression/$suite.mjs" &
  SUITE_PID=$!
  ( sleep "${SUITE_TIMEOUT:-180}"; kill -0 "$SUITE_PID" 2>/dev/null && kill "$SUITE_PID" ) &
  WATCHDOG_PID=$!
  wait "$SUITE_PID"
  SUITE_STATUS=$?
  kill "$WATCHDOG_PID" 2>/dev/null
  if [ "$SUITE_STATUS" -ne 0 ]; then
    echo "（套件退出码 $SUITE_STATUS$( [ "$SUITE_STATUS" -eq 143 ] && echo '，疑似超时被看门狗终止' )）"
    FAILED=1
  fi
done

echo ""
if [ "$FAILED" -eq 0 ]; then echo "全部通过"; else echo "存在失败套件"; fi
exit "$FAILED"
