#!/usr/bin/env bash
# 验证「当前 HEAD 对应的那次部署」是否成功。
# 关键：必须按 commit SHA 匹配运行记录，否则会读到上一次旧的运行而误判成成功。
set -euo pipefail
cd "$(dirname "$0")/../.."

SHA=$(git rev-parse HEAD)
SHORT=${SHA:0:7}
echo "本地 HEAD: $SHORT"

for i in $(seq 1 40); do
  LINE=$(gh run list --limit 20 --json headSha,status,conclusion,displayTitle \
    -q "[.[] | select(.headSha==\"$SHA\")][0] | \"\(.status) \(.conclusion // \"-\") \(.displayTitle)\"" 2>/dev/null || true)
  if [ -z "$LINE" ] || [ "$LINE" = "null" ]; then
    echo "  第 $i 次：还没有 $SHORT 的运行记录…"
    sleep 10
    continue
  fi
  STATUS=$(echo "$LINE" | awk '{print $1}')
  CONCL=$(echo "$LINE" | awk '{print $2}')
  echo "  第 $i 次：$STATUS $CONCL"
  if [ "$STATUS" = "completed" ]; then
    if [ "$CONCL" = "success" ]; then
      echo "部署成功（$SHORT）"
      exit 0
    fi
    echo "部署失败（$SHORT，$CONCL）。查看日志： gh run view --log-failed"
    exit 1
  fi
  sleep 10
done

echo "超时：$SHORT 的运行仍未完成"
exit 1
