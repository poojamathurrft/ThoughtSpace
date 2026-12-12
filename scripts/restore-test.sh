#!/usr/bin/env bash
# Proves a backup restores: restores into a scratch DB and compares row counts of key tables.
# Usage: SOURCE_URL=... SCRATCH_ADMIN_URL=postgresql://user@host/postgres ./scripts/restore-test.sh
set -euo pipefail
DUMP="$(SOURCE_URL="$SOURCE_URL" DATABASE_URL="$SOURCE_URL" "$(dirname "$0")/backup.sh" "$(mktemp -u).dump")"
SCRATCH="rft_restore_$$"
psql "$SCRATCH_ADMIN_URL" -qc "CREATE DATABASE $SCRATCH"
TARGET="${SCRATCH_ADMIN_URL%/*}/$SCRATCH"
trap 'psql "$SCRATCH_ADMIN_URL" -qc "DROP DATABASE IF EXISTS $SCRATCH"; rm -f "$DUMP"' EXIT
pg_restore --no-owner -d "$TARGET" "$DUMP"
ok=1
for t in User Task PointTransaction ReimbursementRequest ReimbursementPayment AuditLog; do
  a=$(psql "$SOURCE_URL" -tAc "SELECT count(*) FROM \"$t\""); b=$(psql "$TARGET" -tAc "SELECT count(*) FROM \"$t\"")
  echo "$t source=$a restored=$b"; [ "$a" = "$b" ] || ok=0
done
# append-only trigger must survive restore
psql "$TARGET" -tAc "SELECT count(*) FROM pg_trigger WHERE tgname='point_tx_append_only'" | grep -q 1 || ok=0
[ $ok = 1 ] && echo "RESTORE OK" || { echo "RESTORE MISMATCH"; exit 1; }
