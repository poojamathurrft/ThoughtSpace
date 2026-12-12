#!/usr/bin/env bash
# Logical backup of the app database. Usage: DATABASE_URL=... ./scripts/backup.sh [outfile]
set -euo pipefail
OUT="${1:-backup-$(date -u +%Y%m%dT%H%M%SZ).dump}"
pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" -f "$OUT"
echo "$OUT"
