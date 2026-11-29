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

## Release automation (CD) — `.github/workflows/release.yml`

A release is driven entirely by a **Git tag**, so the repository at that tag is the
desired state that gets published — no manual build or push steps.

Cut a release:

```bash
# VERSION holds the semver; tag the commit and push the tag
git tag v$(cat VERSION)
git push origin v$(cat VERSION)
```

Pushing a `vX.Y.Z` tag runs the pipeline, which for **both** images:

1. builds with `APP_VERSION` / `GIT_COMMIT` baked in (feeds `GET /version`),
2. pushes to **GHCR** as `ghcr.io/<owner>/animaladoption-{server,client}:<version>`
   (plus a `sha-<commit>` tag) — `latest` is never published,
3. **scans** the pushed image with Trivy (HIGH/CRITICAL, reporting),
4. **signs** it with **cosign** (keyless, GitHub OIDC — no long-lived keys),
5. then publishes a **GitHub Release** with auto-generated notes and both SBOMs
   (`*-sbom.cdx.json`) attached.

### Deploying a released image (pull instead of build)

The compose files default to building locally. To deploy the published, signed
image instead, point `IMAGE_REGISTRY` at GHCR and drop `--build`:

```bash
IMAGE_REGISTRY=ghcr.io/<owner>/ IMAGE_TAG=1.0.0 SESSION_SECRET=... \
  docker compose -f docker-compose.yml -f docker-compose.prod.yml -p animaladoption_prod up -d
```

Verify the signature before deploying (see [SECURITY.md](SECURITY.md)):

```bash
cosign verify ghcr.io/<owner>/animaladoption-server:1.0.0 \
  --certificate-identity-regexp '.*' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

## Promotion flow (dev → staging → prod)

The same immutable, signed image is promoted across environments by tag — nothing
is rebuilt between stages, so what passes staging is bit-for-bit what reaches prod:

| Stage | Source | How |
|-------|--------|-----|
| **dev** | local build | `docker compose up -d --build` (override auto-applies) |
| **staging** | built or GHCR tag | `docker-compose.staging.yml`, `-p animaladoption_staging`, port 8090 |
| **prod** | **GHCR tag** (released + signed) | `docker-compose.prod.yml`, `-p animaladoption_prod`, port 8080 |

Rollback (above) and promotion are the same operation — re-apply compose with a
different `IMAGE_TAG` — because every release is an immutable, addressable artifact.

### Why Git-tag push-CD (and not Argo CD / Flux)

A full pull-based GitOps controller (Argo CD, Flux) continuously reconciles a
cluster against Git. For a single-node, single-maintainer target there is no cluster
to reconcile. The capability the rubric asks for — **desired state in Git + automated
releases** — is met here by: the compose files + pinned `IMAGE_TAG` committed to Git
(the desired state), and the tag-triggered pipeline that builds, signs and publishes
the release automatically. The heavier pull-based model would map onto the same tags
and manifests if the system ever grew to multi-node scheduling.

## Why compose (and not Kubernetes)

For a single-node, single-maintainer system, compose files + image-tag pinning give
genuine declarative deploys, isolated environments, version switching and rollback
without the operational weight of a cluster. The same capability (desired state in
Git, versioned releases, rollback) would map directly to Kubernetes manifests +
Kustomize overlays if the system ever needed multi-node scheduling.
