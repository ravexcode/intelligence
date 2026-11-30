#!/bin/sh
# Writes /config.json from env vars at container start (see src/app/core/config/app-config.ts).
# Public settings only: this file is served to every browser. Never put a secret here.
set -eu
cat > /usr/share/nginx/html/config.json <<JSON
{
  "apiBaseUrl": "${API_BASE_URL:-}"
}
JSON
echo "runtime config written"
