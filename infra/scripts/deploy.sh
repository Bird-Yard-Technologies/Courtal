#!/bin/bash
# Runs the given version in production (COURTAL-101, https://courtal.ro): restarts what changed, waits until every
# service is healthy and reloads Caddy. Called by courtal-deploy (deploy-receive.sh), which has just loaded the
# backend and website images. Run by hand on the server to go back to an earlier version, as long as its images are
# still here (the last 3 are kept):
#
#   /opt/courtal/infra/scripts/deploy.sh sha-1a2b3c4
#   docker images | grep courtal-                      # the versions on this server
#
# The tag is written to infra/.env as COURTAL_VERSION, so a plain "docker compose up" later runs the same images.
set -euo pipefail

version=${1:?Give the image tag, for example sha-1a2b3c4}
keep=3
cd "$(dirname "$0")/.."

previous=$(grep '^COURTAL_VERSION=' .env | cut -d= -f2 || true)
set_version() {
	if grep -q '^COURTAL_VERSION=' .env; then
		sed -i "s/^COURTAL_VERSION=.*/COURTAL_VERSION=$1/" .env
	else
		echo "COURTAL_VERSION=$1" >>.env
	fi
}
set_version "$version"

compose=(docker compose -f docker-compose.prod.yml)
echo "Deploying ${version}"
# Only the public images (PostgreSQL, Caddy, storage) come from a registry; Courtal's own come with the deploy.
"${compose[@]}" pull --quiet --ignore-buildable
"${compose[@]}" up -d --no-build --remove-orphans
# Then wait for every long-running service to be healthy. One-time jobs such as s3-init are left out: they exit when
# done, which "--wait" would count as a failure.
mapfile -t services < <("${compose[@]}" config --services | grep -vx 's3-init')
if ! "${compose[@]}" up -d --no-build --wait --wait-timeout 300 "${services[@]}"; then
	# The new version did not become healthy: show why, put the previous one back, and fail the deploy.
	"${compose[@]}" logs backend web --tail 30 || true
	if [[ -n "$previous" && "$previous" != "$version" ]]; then
		echo "::error::${version} did not start; going back to ${previous}"
		set_version "$previous"
		"${compose[@]}" up -d --no-build --wait --wait-timeout 300 "${services[@]}"
	fi
	exit 1
fi
# Caddy reads its Caddyfile only at start-up, and "up" leaves the proxy running when only that file changed.
"${compose[@]}" exec -T proxy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile

# Keep the newest $keep versions of Courtal's images, for going back by hand. An image still in use is never removed.
images=$(grep '^COURTAL_IMAGES=' .env | cut -d= -f2)
images=${images:-ghcr.io/bird-yard-technologies}
for name in courtal-backend courtal-web; do
	docker images "$images/$name" --format '{{.CreatedAt}}|{{.Repository}}:{{.Tag}}' |
		sort -r | tail -n +"$((keep + 1))" | cut -d'|' -f2 |
		xargs -r docker rmi >/dev/null 2>&1 || true
done
docker image prune -f >/dev/null

"${compose[@]}" ps --format 'table {{.Service}}\t{{.Status}}'
echo "Deployed ${version}"
