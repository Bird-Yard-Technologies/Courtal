#!/bin/bash
# Runs the given images on staging (COURTAL-100): pulls them, restarts what changed and waits until every service is
# healthy. Called by courtal-deploy (deploy-receive.sh); run it by hand on the server to roll back:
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
"${compose[@]}" pull --quiet
"${compose[@]}" up -d --no-build --remove-orphans --wait --wait-timeout 300
docker image prune -af >/dev/null
"${compose[@]}" ps --format 'table {{.Service}}\t{{.Status}}'
echo "Deployed ${version}"
