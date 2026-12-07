#!/bin/bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

if ! command -v npm >/dev/null 2>&1; then
  printf '%s\n' '找不到 npm。请安装 Node.js，或在已配置 Node.js 的终端运行此脚本。' >&2
  exit 1
fi

if [[ ! -x node_modules/.bin/vite || ! -f node_modules/@vitejs/plugin-react/package.json ]]; then
  npm ci
fi

exec npm run dev -- "$@"
