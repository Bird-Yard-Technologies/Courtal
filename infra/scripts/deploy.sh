#!/bin/bash
# Runs the given images on staging (COURTAL-100): pulls them, restarts what changed and waits until every service is
# healthy. Called by courtal-deploy (deploy-receive.sh), which signs in to the registry first. Run by hand on the server
# it restarts the stack with images already there:
#
#   /opt/courtal/infra/scripts/deploy.sh sha-1a2b3c4
#
# The tag is written to infra/.env as COURTAL_VERSION, so a plain "docker compose up" later runs the same images.
set -euo pipefail

version=${1:?Give the image tag, for example sha-1a2b3c4}
cd "$(dirname "$0")/.."

if grep -q '^COURTAL_VERSION=' .env; then
	sed -i "s/^COURTAL_VERSION=.*/COURTAL_VERSION=${version}/" .env
else
	echo "COURTAL_VERSION=${version}" >>.env
fi

compose=(docker compose -f docker-compose.prod.yml -f docker-compose.staging.yml)
echo "Deploying ${version}"
# Run by hand there is no registry sign-in: the images already on this server are used, and "up" stops if one is missing.
"${compose[@]}" pull --quiet || echo "Could not pull every image; using the ones already on this server."
"${compose[@]}" up -d --no-build --remove-orphans
# Then wait for every long-running service to be healthy. One-time jobs such as s3-init are left out: they exit when
# done, which "--wait" would count as a failure.
mapfile -t services < <("${compose[@]}" config --services | grep -vx 's3-init')
"${compose[@]}" up -d --no-build --wait --wait-timeout 300 "${services[@]}"
# Caddy reads its Caddyfile only at start-up, and "up" leaves the proxy running when only that file changed.
"${compose[@]}" exec -T proxy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
docker image prune -af >/dev/null
"${compose[@]}" ps --format 'table {{.Service}}\t{{.Status}}'
echo "Deployed ${version}"
