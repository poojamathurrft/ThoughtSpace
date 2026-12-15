#!/usr/bin/env bash
# Weekly database backup. Required env: DATABASE_URL (private URL), S3_ENDPOINT, S3_BUCKET,
# S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY. Optional: S3_REGION (default auto), BACKUP_KEEP (default 12).
set -euo pipefail
for v in DATABASE_URL S3_ENDPOINT S3_BUCKET S3_ACCESS_KEY_ID S3_SECRET_ACCESS_KEY; do
  [ -n "${!v:-}" ] || { echo "ERROR: $v is not set" >&2; exit 1; }
done
export AWS_ACCESS_KEY_ID="$S3_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$S3_SECRET_ACCESS_KEY" AWS_DEFAULT_REGION="${S3_REGION:-auto}"
KEEP="${BACKUP_KEEP:-12}"
ENDPOINT="$S3_ENDPOINT"; case "$ENDPOINT" in http://*|https://*) ;; *) ENDPOINT="https://$ENDPOINT" ;; esac
S3=(aws s3 --endpoint-url "$ENDPOINT")
OUT="$(mktemp -d)/db.dump"
KEY="db/$(date -u +%Y-%m-%dT%H%MZ).dump"

pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" -f "$OUT"
pg_restore --list "$OUT" >/dev/null          # fails the run if the dump is unreadable
[ "$(stat -c %s "$OUT")" -gt 1024 ] || { echo "ERROR: dump is suspiciously small" >&2; exit 1; }
"${S3[@]}" cp "$OUT" "s3://$S3_BUCKET/$KEY" --only-show-errors
echo "uploaded $KEY ($(stat -c %s "$OUT") bytes)"

# keep only the newest $KEEP dumps (names sort by date)
mapfile -t old < <("${S3[@]}" ls "s3://$S3_BUCKET/db/" | awk '{print $4}' | grep '\.dump$' | sort | head -n "-$KEEP" || true)
for f in "${old[@]}"; do "${S3[@]}" rm "s3://$S3_BUCKET/db/$f" --only-show-errors && echo "pruned $f"; done
