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
# The image first starts a temporary server for its setup, on the socket only, then restarts. Only the real server
# listens on TCP, so readiness is checked there.
for _ in $(seq 1 60); do
	docker exec "$name" pg_isready -h 127.0.0.1 -U postgres -d courtal >/dev/null 2>&1 && break
	sleep 1
done

gunzip -c "$file" | docker exec -i "$name" psql -h 127.0.0.1 -q -v ON_ERROR_STOP=1 -U postgres -d courtal >/dev/null
docker exec "$name" psql -h 127.0.0.1 -U postgres -d courtal -tA -c "
	SELECT 'migrations: ' || max(version::int) FROM flyway_schema_history WHERE success;
	SELECT 'users: ' || count(*) FROM users;
	SELECT 'games: ' || count(*) FROM games;
	SELECT 'chat messages: ' || count(*) FROM chat_messages;
	SELECT 'calendar venues: ' || count(*) FROM managed_venues;
	SELECT 'calendar courts: ' || count(*) FROM managed_courts;
	SELECT 'calendar bookings: ' || count(*) FROM court_bookings;"
echo "Restore OK"
