#!/usr/bin/env bash
# The launch reset (COURTAL-252, decisions D14 and D32): clears the players' data and keeps the venue calendar's,
# the venues' admins' accounts with their sign-in included. What it clears and keeps is in launch-reset.sql.
#
# On the server, from /opt/courtal/infra:
#
#   scripts/launch-reset.sh --dry-run   # runs it and undoes it, showing what would be left
#   scripts/launch-reset.sh             # asks to confirm, backs up the database, then resets
set -euo pipefail
cd "$(dirname "$0")/.."
compose=(docker compose -f docker-compose.prod.yml)
sql="$(cat scripts/launch-reset.sql)"
counts="
SELECT 'users left: ' || count(*) FROM users;
SELECT 'venue admins: ' || count(*) FROM venue_admins;
SELECT 'calendar bookings: ' || count(*) FROM court_bookings;
SELECT 'games: ' || count(*) FROM games;
SELECT 'chat messages: ' || count(*) FROM chat_messages;"

run() {
	"${compose[@]}" exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -q -tA -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
}

if [[ "${1:-}" == "--dry-run" ]]; then
	printf 'BEGIN;\n%s\n%s\nROLLBACK;\n' "$sql" "$counts" | run
	echo "Dry run: nothing was changed."
	exit 0
fi

echo "This deletes every player's games, chats, groups, levels and notifications, and every account that does not"
echo "manage a venue. The venue calendar and its admins stay. A backup is made first."
read -r -p "Type RESET to go on: " answer
[[ "$answer" == "RESET" ]] || { echo "Nothing was changed."; exit 1; }

scripts/backup.sh
printf 'BEGIN;\n%s\n%s\nCOMMIT;\n' "$sql" "$counts" | run
echo "Done. Restart the backend so nobody keeps an old session: ${compose[*]} restart backend"
