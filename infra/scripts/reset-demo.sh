#!/usr/bin/env bash
# Puts the demo venue ("Baza demo Courtal", slug demo) back as it was, after a pitch (COURTAL-243): deletes it with
# its courts and bookings, then restarts the backend, which makes it again as new. Run on the server, from
# /opt/courtal/infra:
#
#   scripts/reset-demo.sh
set -euo pipefail
cd "$(dirname "$0")/.."
compose=(docker compose -f docker-compose.prod.yml)
"${compose[@]}" exec -T postgres sh -c \
	'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DELETE FROM managed_venues WHERE slug = '"'"'demo'"'"'"'
"${compose[@]}" up -d --force-recreate --no-build backend
echo "The demo venue is deleted; the backend makes it again as it starts."
