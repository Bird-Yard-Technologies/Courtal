#!/bin/bash
# The only command the deploy key may run on the server, installed as /usr/local/bin/courtal-deploy (COURTAL-101).
# GitHub Actions calls it after CI passes on main:
#
#   tar -c infra-files images.tar.gz | ssh deploy@SERVER sha-<commit>
#
# - The command is the image tag to run, for example sha-1a2b3c4.
# - The input is a tar of the stack's files (compose file, Caddyfile, scripts) and images.tar.gz: the backend and
#   website images, from "docker save". The files replace the ones in /opt/courtal/infra (the settings in infra/.env
#   stay as they are) and the images are loaded into Docker.
# No registry is involved: GitHub's package storage is not used, so it costs nothing (2026-12-14).
set -euo pipefail

version=${SSH_ORIGINAL_COMMAND:-}
if [[ ! $version =~ ^sha-[0-9a-f]{7,40}$ ]]; then
	echo "Expected an image tag like sha-1a2b3c4, got: ${version}" >&2
	exit 2
fi

dir=/opt/courtal/infra
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

tar -xf - -C "$work" --no-same-owner
if [[ -f "$work/images.tar.gz" ]]; then
	echo "Loading the images"
	gunzip -c "$work/images.tar.gz" | docker load
	rm "$work/images.tar.gz"
fi
cp -R "$work/." "$dir/"

"$dir/scripts/deploy.sh" "$version"
