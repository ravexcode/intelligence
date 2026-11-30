#!/bin/sh
# Writes /config.json from env vars at container start (see src/app/core/config/app-config.ts).
set -eu
case "${DEV_AUTH:-false}" in true) dev=true ;; *) dev=false ;; esac
cat > /usr/share/nginx/html/config.json <<JSON
{
  "apiBaseUrl": "${API_BASE_URL:-}",
  "supabaseUrl": "${SUPABASE_URL:-}",
  "supabaseAnonKey": "${SUPABASE_ANON_KEY:-}",
  "devAuth": ${dev}
}
JSON
echo "runtime config written (devAuth=${dev})"
