# Deployment, versioning & rollback

Declarative, version-pinned deployment with a tested rollback path.

## Declarative desired state

The compose files in Git are the single source of truth — there are no manual
`docker run` steps. A deployment is always `docker compose … up`, and what runs is
determined entirely by the committed files plus two inputs: the release tag
(`IMAGE_TAG`) and the environment's secret.

## Versioning scheme

- `VERSION` holds the current semantic version (`MAJOR.MINOR.PATCH`).
- Images are tagged `animaladoption-server:<version>` and
  `animaladoption-client:<version>`. **`latest` is never used in staging/prod** —
  `IMAGE_TAG` is required there, so a deploy always names an explicit release.
- The running version is observable at **`GET /version`** (proxied at
  `http://localhost:8080/version` in prod), reporting the app version and git commit,
  baked into the image at build time via the `APP_VERSION` / `GIT_COMMIT` build args.

## Deploy a version (prod)

```bash
export SESSION_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
IMAGE_TAG=1.0.0 GIT_COMMIT=$(git rev-parse --short HEAD) \
  docker compose -f docker-compose.yml -f docker-compose.prod.yml -p animaladoption_prod up -d --build

curl http://localhost:8080/version      # -> {"version":"1.0.0","commit":"..."}
```

Staging is identical with `docker-compose.staging.yml` and port `8090`.

## Upgrade / version switch

Build + run the next tag:

```bash
IMAGE_TAG=1.1.0 GIT_COMMIT=$(git rev-parse --short HEAD) \
  docker compose -f docker-compose.yml -f docker-compose.prod.yml -p animaladoption_prod up -d --build
```

## Rollback

Re-run with a **previous** tag. If that image was built before, no rebuild is
needed — the rollback is just a re-apply:

```bash
IMAGE_TAG=1.0.0 \
  docker compose -f docker-compose.yml -f docker-compose.prod.yml -p animaladoption_prod up -d
```

## Tested rollback — evidence

Captured from an actual run (`GET /version` after each step):

| Step | Command (IMAGE_TAG) | `GET /version` |
|------|---------------------|----------------|
| Deploy | `1.0.0` (build) | `{"version":"1.0.0","commit":"b3f1b16"}` |
| Upgrade | `1.1.0` (build) | `{"version":"1.1.0","commit":"b3f1b16"}` |
| **Rollback** | `1.0.0` (no rebuild) | `{"version":"1.0.0","commit":"b3f1b16"}` |

Both tags remain available locally (`animaladoption-server:1.0.0`,
`animaladoption-server:1.1.0`), so rollback is instant and does not depend on
rebuilding from source.

## Why compose (and not Kubernetes)

For a single-node, single-maintainer system, compose files + image-tag pinning give
genuine declarative deploys, isolated environments, version switching and rollback
without the operational weight of a cluster. The same capability (desired state in
Git, versioned releases, rollback) would map directly to Kubernetes manifests +
Kustomize overlays if the system ever needed multi-node scheduling.
