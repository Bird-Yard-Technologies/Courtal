# Running courtal.ro

How production is run, backed up, restored and rolled back (COURTAL-101). How the server was set up is in `infra/README.md`; the security checklist is in `infra/SECURITY.md`.

## Where things are

- **Address:** https://courtal.ro. The former `staging.courtal.ro` sends visitors on to it.
- **Server:** Hetzner Cloud `courtal-1` (CPX02, Helsinki), IP `5.222.55.9` (decision D14). SSH as `root` with a team member's key.
- **Stack:** `/opt/courtal/infra` (compose project `courtal-prod`). Its settings and secrets are in `/opt/courtal/infra/.env`, owned by `deploy`, mode 600. Never copy them off the server.
- **Deploys:** every commit on main, once CI passes (the Deploy workflow on GitHub). There is no separate staging; the database is reset at the public launch, except the venue calendar's data (D32).
- **Backups:** `/opt/courtal/backups/courtal-<time>.sql.gz`, every night at 03:30 Cluj time, kept 30 days.

## Looking at it

```
ssh root@5.222.55.9
cd /opt/courtal/infra
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs backend --since 1h
systemctl list-timers courtal-backup.timer     # when the next backup runs
ls -lh /opt/courtal/backups                    # the backups
```

## Rolling back a bad change

1. Revert the change on main (a pull request with `git revert`) and merge it.
2. The Deploy workflow deploys the revert like any other commit, in a few minutes.

Faster, while it's being fixed: the server keeps the last 3 versions of the images, so one of them can be started at once:

```
docker images | grep courtal-                                  # the versions here
sudo -u deploy /opt/courtal/infra/scripts/deploy.sh sha-<commit>
```

The next merge to main deploys the newest version again.

Database migrations only ever add, so the previous version runs on the newer schema. If a migration itself was the problem, restore a backup (below).

## Taking a backup now

```
sudo -u deploy /opt/courtal/infra/scripts/backup.sh
```

Do this before anything risky: a big migration, a manual data fix.

## Checking a backup restores

```
/opt/courtal/infra/scripts/restore-check.sh            # the newest backup
/opt/courtal/infra/scripts/restore-check.sh FILE       # a given one
```

It loads the backup into a throwaway PostgreSQL container, prints the migration version and how many users, games and chat messages came back, and removes the container. Production is not touched. Done on 2026-12-11; repeat after big schema changes.

## Restoring production from a backup

This replaces everything in the database with the backup. Everything written since that backup is lost.

```
cd /opt/courtal/infra
c="docker compose -f docker-compose.prod.yml"
sudo -u deploy /opt/courtal/infra/scripts/backup.sh          # keep a copy of the current state first
$c stop backend web                                         # nobody writes while it restores
$c exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
gunzip -c /opt/courtal/backups/FILE.sql.gz | $c exec -T postgres sh -c 'psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
$c up -d --no-build --wait backend web
```

Then check https://courtal.ro/api/v1/version answers, and sign in.

## Resetting the database at the public launch

As decided in D14, the data from before the launch is thrown away:

1. Take a backup (above), in case anything is needed later.
2. Stop `backend` and `web`, then drop and recreate the database (the `dropdb` and `createdb` line above).
3. Start them again. Flyway creates every table and loads the reference data from the seed.
4. Remove the `X-Robots-Tag: noindex` line from `infra/Caddyfile`, so search engines may index Courtal.

## Not covered yet

- **Off-server backups.** The copies are on the same server, so losing the server loses them. Off-server copies (a Hetzner Storage Box or object storage) are an open choice in D14.
- **Bug report screenshots** (RustFS) are not backed up.
- **Zero-downtime deploys.** A deploy restarts the backend and the website, a few seconds each.
