#!/bin/bash
# Prepares a fresh Ubuntu server for Courtal (COURTAL-100). Run it once as root; running it again is safe.
#
#   ssh root@SERVER 'bash -s -- "ssh-ed25519 AAAA... courtal-deploy"' < infra/scripts/prepare-server.sh
#
# The argument is the public half of the deploy key that GitHub Actions uses. What it does:
# - a 2 GB swap file, so a 1 GB server slows down instead of stopping a program when memory runs out;
# - automatic security updates;
# - Docker, from Docker's own package repository;
# - SSH with keys only, no passwords;
# - a "deploy" user that may only run courtal-deploy (see deploy-receive.sh), and /opt/courtal/infra for the stack;
# - a nightly database backup (backup.sh) into /opt/courtal/backups, kept 30 days.
set -euo pipefail

deploy_key=${1:?Give the deploy public key as the first argument}
export DEBIAN_FRONTEND=noninteractive

echo "== Swap"
if ! grep -q '^/swapfile ' /proc/swaps; then
	fallocate -l 2G /swapfile
	chmod 600 /swapfile
	mkswap /swapfile >/dev/null
	swapon /swapfile
	grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi
# Use the swap only when memory is really short.
echo 'vm.swappiness=10' >/etc/sysctl.d/90-courtal.conf
sysctl -q --system

echo "== Updates"
apt-get update -q
apt-get upgrade -yq
apt-get install -yq ca-certificates curl unattended-upgrades
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "== Docker"
if ! command -v docker >/dev/null; then
	install -m 0755 -d /etc/apt/keyrings
	curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
	chmod a+r /etc/apt/keyrings/docker.asc
	. /etc/os-release
	echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
		>/etc/apt/sources.list.d/docker.list
	apt-get update -q
	apt-get install -yq docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi
# Keep container logs small.
cat >/etc/docker/daemon.json <<'JSON'
{ "log-driver": "local", "log-opts": { "max-size": "10m", "max-file": "3" } }
JSON
systemctl restart docker

echo "== SSH: keys only"
cat >/etc/ssh/sshd_config.d/90-courtal.conf <<'CONF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
CONF
systemctl reload ssh

echo "== Deploy user"
id deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/bash deploy
usermod -aG docker deploy
install -d -o deploy -g deploy -m 0750 /opt/courtal /opt/courtal/infra
install -d -o deploy -g deploy -m 0700 /home/deploy/.ssh
# The key can only run courtal-deploy: no shell, no port forwarding.
echo "command=\"/usr/local/bin/courtal-deploy\",restrict ${deploy_key}" >/home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys

echo "== Nightly database backup (backup.sh, from the stack's files once deployed)"
install -d -o deploy -g deploy -m 0700 /opt/courtal/backups
cat >/etc/systemd/system/courtal-backup.service <<'UNIT'
[Unit]
Description=Courtal database backup
After=docker.service

[Service]
Type=oneshot
User=deploy
ExecStart=/opt/courtal/infra/scripts/backup.sh
UNIT
cat >/etc/systemd/system/courtal-backup.timer <<'UNIT'
[Unit]
Description=Courtal database backup, every night

[Timer]
OnCalendar=*-*-* 03:30:00 Europe/Bucharest
Persistent=true

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now courtal-backup.timer

echo "== Done. Next: install courtal-deploy and fill in /opt/courtal/infra/.env (see infra/README.md)."
