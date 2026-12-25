#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

started=()
cleanup() {
  if (("${#started[@]}")); then
    kill "${started[@]}" 2>/dev/null || true
    wait "${started[@]}" 2>/dev/null || true
  fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

preview_ready() {
  curl --silent --fail --max-time 1 http://127.0.0.1:4471/ >/dev/null
}
browser_ready() {
  curl --silent --fail --max-time 1 http://127.0.0.1:9333/json/version | grep -q '"Browser": *"Lightpanda/'
}
wait_until_ready() {
  local check=$1 pid=$2
  for ((attempt = 0; attempt < 100; attempt++)); do
    if "$check"; then return; fi
    if ! kill -0 "$pid" 2>/dev/null; then break; fi
    sleep 0.1
  done
  printf '%s did not become ready\n' "$check" >&2
  return 1
}

if ! preview_ready; then
  bunx astro preview --port 4471 --host 127.0.0.1 --ignore-lock &
  started+=("$!")
  wait_until_ready preview_ready "$!"
fi

if ! browser_ready; then
  lightpanda serve --host 127.0.0.1 --port 9333 &
  started+=("$!")
  wait_until_ready browser_ready "$!"
fi

bun test e2e-lp "$@"
