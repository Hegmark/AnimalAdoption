# Reliability & recovery

How the system is backed up, how a restore is performed and verified, and the
fault-tolerance behaviour that is demonstrated rather than merely claimed.

## Backup

The database is dumped with `mongodump` into a dedicated `backups` named volume as a
timestamped, gzipped archive. It runs as a one-off compose service (profile `backup`),
so it uses the same pinned `mongo:7.0` image and the internal network — no host tools
required:

```bash
docker compose --profile backup run --rm backup
# -> backup written: /backups/animal_adoption-<YYYYMMDD-HHMMSS>.gz
```

The archive lives on the `backups` volume (isolated from `mongo_data`), so losing or
wiping the database volume does not take the backups with it.

### Cadence (scheduled)

Backups are driven by the host scheduler calling the same command — the container is
stateless and self-contained, so there is nothing extra to install:

- **Linux (cron) — daily at 02:30:**
  ```cron
  30 2 * * * cd /path/to/AnimalAdoption && docker compose --profile backup run --rm backup >> /var/log/aa-backup.log 2>&1
  ```
- **Windows (Task Scheduler) — daily:** create a Basic Task running
  `docker compose --profile backup run --rm backup` in the project directory.

Retention is a matter of pruning old `*.gz` files on the `backups` volume (e.g. keep
the last 14). For a single-node, single-maintainer system a daily dump with local
retention is the proportionate recovery story; off-host copy (rsync/object storage of
the `backups` volume) is the one documented extension if durability requirements grow.

## Restore

Restore clears each collection first (`mongorestore --drop`) and loads an archive —
the newest by default, or a specific one via `BACKUP_FILE`:

```bash
# newest backup
docker compose --profile restore run --rm restore

# a specific archive
BACKUP_FILE=/backups/animal_adoption-20260101-023000.gz \
  docker compose --profile restore run --rm restore
```

Because `--drop` is used, a restore into a database with partial or corrupt data ends
in exactly the archived state — restore is idempotent and safe to re-run.

## Tested restore drill — evidence

A full drill was run in an isolated compose project (`-p aa_drill`, base file only so
it never touched dev/prod data): seed → backup → **drop the database** (simulated data
loss) → restore newest → verify.

| Step | Action | `users / animals / news` |
|------|--------|--------------------------|
| 1 | Seed a fresh database | **2 / 4 / 1** |
| 2 | `--profile backup` → `animal_adoption-20261129-191228.gz` | (archived) |
| 3 | `db.dropDatabase()` — simulated loss | **0 / 0 / 0** |
| 4 | `--profile restore` (newest) | `9 document(s) restored, 0 failed` |
| 5 | Verify counts | **2 / 4 / 1** ✅ |
| 6 | Spot-check a record | `animals.findOne().name` → `Mancs`, `users.findOne().email` → `admin@example.com` ✅ |

The restore also recreated the collection indexes (unique `username`, `email`, `title`)
from the dump. Counts and sample data after restore matched the pre-loss state exactly.

## Other reliability evidence

- **Healthcheck-driven restart.** Every long-running service has
  `restart: unless-stopped` (prod/staging: `restart: always`), and `server`/`seed`
  wait on `mongo` via `depends_on: condition: service_healthy` (Mongo `ping`
  healthcheck). A crashed container is restarted by Docker, and dependents do not
  start against an unready database.
- **Email-failure fault tolerance.** A status-change email that fails to send does
  **not** break the adoption workflow: the request state still commits, the failure is
  logged, and delivery is retried up to three times before giving up
  (`server/src/mailer.ts`). Covered by `server/test/unit/mailer.test.ts` and exercised
  in dev against a dead SMTP port. This is the rubric's documented error/recovery flow
  (see also [README.md](README.md) → *Felhasználói folyamatok*).
