#!/bin/bash
# The only command the deploy key may run on the server, installed as /usr/local/bin/courtal-deploy (COURTAL-100).
# GitHub Actions calls it after CI passes on main:
#
#   { echo "$REGISTRY_TOKEN"; tar -cz infra files; } | ssh deploy@SERVER sha-<commit>
#
# - The command is the image tag to run, for example sha-1a2b3c4.
# - The first line of the input is a short-lived token for the GitHub container registry. It is used for this one
#   pull and never stored.
# - The rest of the input is a tar.gz of the stack's files (compose files, Caddyfiles, scripts). They replace the
#   ones in /opt/courtal/infra; the settings in infra/.env stay as they are.
set -euo pipefail

version=${SSH_ORIGINAL_COMMAND:-}
if [[ ! $version =~ ^sha-[0-9a-f]{7,40}$ ]]; then
	echo "Expected an image tag like sha-1a2b3c4, got: ${version}" >&2
	exit 2
fi

dir=/opt/courtal/infra
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

IFS= read -r token
mkdir "$work/files"
tar -xzf - -C "$work/files" --no-same-owner
cp -R "$work/files/." "$dir/"

# A registry sign-in for this run only.
export DOCKER_CONFIG="$work/docker"
mkdir "$DOCKER_CONFIG"
printf '%s' "$token" | docker login ghcr.io --username courtal-deploy --password-stdin >/dev/null

"$dir/scripts/deploy.sh" "$version"
