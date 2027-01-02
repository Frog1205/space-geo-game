#!/usr/bin/env bash
# Codex 接力脚本：在第二台电脑上由定时任务调用，每次跑一轮开发
# 用法：bash scripts/codex-relay.sh   （在仓库根目录运行；日志写入 logs/codex-日期.log）
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p logs
LOG="logs/codex-$(date +%Y%m%d-%H%M).log"
{
  echo "== $(date) 开始"
  git fetch origin && git checkout dev && git pull --rebase origin dev
  # 非交互模式运行 Codex。参数以本机 `codex exec --help` 为准：
  # 需要允许写仓库文件、运行 npm / node 并执行 git push（需要网络）。
  codex exec ${CODEX_FLAGS:---full-auto} "$(cat scripts/codex-prompt.md)"
  echo "== $(date) 结束"
} >> "$LOG" 2>&1
