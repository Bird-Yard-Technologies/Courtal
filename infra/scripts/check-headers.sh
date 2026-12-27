#!/usr/bin/env bash
# Checks the security headers that infra/Caddyfile adds, with the real Caddy in front of a pretend website and backend:
# every header is there exactly once, whichever of them the website or the backend sends itself (COURTAL-337).
# Needs Docker. GitHub runs it when infra/ changes.
set -euo pipefail
cd "$(dirname "$0")/.."

image=$(grep -oE 'caddy:[0-9][^[:space:]"]*' docker-compose.prod.yml | head -1)
name="courtal-headers-$$"
work=$(mktemp -d)
cleanup() {
	docker rm -f "$name" "$name-pretend" >/dev/null 2>&1 || true
	docker network rm "$name" >/dev/null 2>&1 || true
	rm -r "$work"
}
trap cleanup EXIT

cat >"$work/Caddyfile" <<'CADDY'
:3000 {
	header Server "pretend"
	header X-Powered-By "pretend"
	header /page Content-Security-Policy "script-src 'self'"
	respond "website"
}
:8080 {
	header Content-Security-Policy "default-src 'none'"
	header X-Frame-Options "DENY"
	header Referrer-Policy "no-referrer"
	respond "backend"
}
CADDY

docker network create "$name" >/dev/null
docker create --name "$name-pretend" --network "$name" --network-alias web --network-alias backend "$image" >/dev/null
tar -C "$work" -c Caddyfile | docker cp - "$name-pretend:/etc/caddy" >/dev/null
docker create --name "$name" --network "$name" "$image" >/dev/null
tar -c Caddyfile | docker cp - "$name:/etc/caddy" >/dev/null
docker start "$name-pretend" "$name" >/dev/null

# The answer's headers for a path of an address, asked from inside the proxy, so no port is needed.
headers() {
	docker exec "$name" wget -q -S -O /dev/null --header "Host: $1" "http://localhost$2" 2>&1 | tr -d '\r'
}
# Whether the answer has this in it. Not through a pipe: grep -q stops reading at the first match, and with pipefail that
# could count as a failure.
has() {
	local got
	got=$(headers "$1" "$2") || true
	grep -qF -- "$3" <<<"$got"
}
for _ in $(seq 1 20); do
	has localhost /page "200 OK" && break
	sleep 0.5
done

failed=0
fail() {
	echo "FAILED: $1"
	failed=1
}
for host in localhost management.localhost; do
	for path in /page /file.png /api/v1/version; do
		got=$(headers "$host" "$path")
		for header in Strict-Transport-Security X-Content-Type-Options X-Frame-Options Referrer-Policy \
			Permissions-Policy Content-Security-Policy; do
			count=$(grep -ci "^ *$header:" <<<"$got" || true)
			[ "$count" = 1 ] || fail "$host$path has $header $count times"
		done
		! grep -qiE "^ *(Server|X-Powered-By):" <<<"$got" || fail "$host$path says what it runs on"
	done
	# What the website and the backend send themselves stays.
	has "$host" /page "script-src 'self'" || fail "$host/page lost its own script rules"
	has "$host" /api/v1/version "no-referrer" || fail "$host/api lost its own Referrer-Policy"
done
has localhost /page "microphone=(self)" || fail "the assistant may not ask for the microphone"
has management.localhost /page "microphone=()" || fail "the venue calendar may ask for the microphone"

[ "$failed" = 0 ] && echo "All security headers are there."
exit "$failed"
