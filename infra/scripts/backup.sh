#!/bin/bash
# Daily copy of the production database (COURTAL-101), kept 30 days in /opt/courtal/backups on the server itself.
# Installed by prepare-server.sh as a cron job that runs every night at 03:30 Cluj time; run it by hand any time:
#
#   /opt/courtal/infra/scripts/backup.sh
#
# The copies are on the same server, so they protect against mistakes and bad migrations, not against losing the
# server. Off-server copies (a Storage Box or object storage) are an open choice in D14. Uploaded bug report
# screenshots (RustFS) are not included.
set -euo pipefail

dir=/opt/courtal/backups
keep_days=30
cd "$(dirname "$0")/.."

mkdir -p "$dir"
chmod 700 "$dir"
file="$dir/courtal-$(date -u +%Y-%m-%dT%H%MZ).sql.gz"

# pg_dump runs inside the database container, which knows its own user and database from its environment.
docker compose -f docker-compose.prod.yml exec -T postgres \
	sh -c 'pg_dump --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"' |
	gzip >"$file.partial"
mv "$file.partial" "$file"
chmod 600 "$file"

find "$dir" -name 'courtal-*.sql.gz' -mtime +"$keep_days" -delete
echo "Backed up to $file ($(du -h "$file" | cut -f1))"
