#!/bin/bash
# Proves a backup can be restored (COURTAL-101): loads it into a throwaway PostgreSQL container, prints what came back,
# and removes the container. Production is not touched.
#
#   /opt/courtal/infra/scripts/restore-check.sh                       # the newest backup
#   /opt/courtal/infra/scripts/restore-check.sh /opt/courtal/backups/courtal-2026-12-11T1830Z.sql.gz
#
# To restore production itself, see docs/production.md.
set -euo pipefail

file=${1:-$(ls -1t /opt/courtal/backups/courtal-*.sql.gz | head -1)}
name=courtal-restore-check
echo "Restoring $file into a throwaway database"

docker rm -f "$name" >/dev/null 2>&1 || true
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$name" -e POSTGRES_PASSWORD=check -e POSTGRES_DB=courtal postgres:16-alpine >/dev/null
for _ in $(seq 1 30); do
	docker exec "$name" pg_isready -U postgres -d courtal >/dev/null 2>&1 && break
	sleep 1
done

gunzip -c "$file" | docker exec -i "$name" psql -q -v ON_ERROR_STOP=1 -U postgres -d courtal >/dev/null
docker exec "$name" psql -U postgres -d courtal -tA -c "
	SELECT 'migrations: ' || max(version::int) FROM flyway_schema_history WHERE success;
	SELECT 'users: ' || count(*) FROM users;
	SELECT 'games: ' || count(*) FROM games;
	SELECT 'chat messages: ' || count(*) FROM chat_messages;"
echo "Restore OK"
