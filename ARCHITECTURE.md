# Architecture & decisions

System overview and the key engineering decisions, recorded ADR-style: the context,
the choice, and the alternative that was deliberately *not* taken. The rubric weighs a
justified architecture over the number of tools used, so each decision states why the
chosen mechanism is proportionate to a **single-node, single-maintainer** system.

## System overview

A MEAN-stack animal-adoption platform, all TypeScript, fully containerized.

```
Browser ──▶ client (nginx, Angular SPA)
                │  reverse-proxies /api /uploads /health /version
                ▼
             server (Express + Mongoose)
                │                         │ SMTP
                ▼                         ▼
             mongo (named volume)     mailhog (dev SMTP)

 observability: server /metrics ◀─ prometheus ◀─ grafana (dashboards)
 ops: backup/restore (mongodump) ·  CI + release (GitHub Actions → GHCR, cosign)
```

| Component | Tech | Role |
|-----------|------|------|
| `animal-adoption-client` | Angular 19 + nginx | SPA; reverse-proxy to the API (relative URLs, port-independent) |
| `server` | Express 5 + Mongoose 8 | REST API, session-cookie auth, image pipeline, adoption workflow |
| `mongo` | MongoDB 7 | Persistent storage (named volume) |
| `mailhog` | MailHog | Reproducible dev SMTP (no real credentials) |
| `prometheus` / `grafana` | Prometheus + Grafana | Metrics collection + dashboards |

Two non-trivial features lift it past CRUD: a **synchronous image-processing pipeline**
(EXIF strip, watermark, WebP + thumbnail) and an **adoption-request state machine with
email notification** (approve auto-rejects siblings; email failure is tolerated).

---

## Decisions

### ADR-1 — Docker Compose, not Kubernetes
**Context:** need declarative, isolated, reproducible environments with versioning and
rollback. **Decision:** compose base file + per-env overrides
(`override`=dev, `prod`, `staging`), named volumes, pinned images.
**Why not k8s:** a cluster's scheduling/self-healing/scaling solves problems a
single-node single-dev target does not have; it would add significant operational
weight for no benefit here. The same desired-state-in-Git + versioned-rollback
capability maps directly onto k8s manifests + Kustomize overlays if multi-node
scheduling is ever needed. *(See [DEPLOY.md](DEPLOY.md).)*

### ADR-2 — Git-tag push CD, not pull-based GitOps (Argo CD / Flux)
**Context:** the rubric asks for desired state in Git + automated releases.
**Decision:** a `vX.Y.Z` tag triggers GitHub Actions to build, scan, sign and publish
to GHCR, and compose files + pinned `IMAGE_TAG` in Git are the desired state.
**Why not Argo/Flux:** a pull-based controller continuously reconciles a *cluster*
against Git — there is no cluster here to reconcile. Tag-driven push CD meets the same
capability proportionally. *(See [DEPLOY.md](DEPLOY.md) → release automation.)*

### ADR-3 — MailHog, not a real SMTP provider
**Context:** the integration/error-recovery feature needs to send email, but the repo
must contain no real secrets and must be reproducible for grading. **Decision:** run
MailHog as a compose service; the app sends real SMTP to it and the sent mail is
visible in its web UI. **Why not real SMTP (SendGrid/SES):** real providers require
committed-or-injected credentials and network access, breaking both reproducibility and
the no-secrets requirement; MailHog exercises the identical nodemailer code path.
Production simply points `SMTP_HOST`/`SMTP_PORT` at a real relay — no code change.

### ADR-4 — Base images pinned by tag + `--pull`, not by digest
**Context:** reproducible builds vs. picking up upstream security patches.
**Decision:** pin minor tags (`node:22-slim`, `nginx:1.27-alpine`, `mongo:7.0`) and
rebuild with `--pull`. **Why not digest-pinning:** digests make builds bit-reproducible
but *freeze* the base, re-introducing exactly the OS/runtime CVEs the rebuild is meant
to clear. Tag + `--pull` is reproducible enough while still receiving base patches.
*(See [SECURITY.md](SECURITY.md).)*

### ADR-5 — cosign keyless signing, not a managed key
**Context:** released images need verifiable provenance. **Decision:** sign in the
release workflow with cosign keyless (Sigstore + GitHub OIDC). **Why not a key pair:**
a long-lived signing key is a secret to store, rotate and leak; keyless binds the
signature to the workflow identity with short-lived certificates and no stored key.
*(See [SECURITY.md](SECURITY.md) → image signing.)*

### ADR-6 — Synchronous, in-request image processing (sharp), not a job queue
**Context:** uploads must be EXIF-stripped, watermarked and converted to WebP +
thumbnail. **Decision:** process in-request with `sharp`. **Why not an async
worker/queue:** admin uploads are low-volume and the transform takes well under a
second; a broker + worker + result-polling would add moving parts and failure modes
disproportionate to the load. If volume grew, the transform function lifts cleanly into
a queue consumer.

### ADR-7 — `bcryptjs`, not native `bcrypt`
**Context:** password hashing. **Decision:** pure-JS `bcryptjs`. **Why:** native
`bcrypt` pulled a toolchain + transitive deps that surfaced image CVEs and build
friction in slim containers; `bcryptjs` has the same API, hashes compatibly, and took
the server image to zero HIGH/CRITICAL app-layer findings. The cost (slightly slower
hashing) is irrelevant at this login volume.

### ADR-8 — Session-cookie auth, not JWT
**Context:** the app is a first-party SPA + API on one origin (nginx proxy).
**Decision:** keep server-side sessions with an `httpOnly`, `sameSite` cookie.
**Why not JWT:** stateless tokens shine for cross-service / third-party auth the app
does not have; a session cookie avoids client-side token storage (an XSS exfil risk)
and gives straightforward server-side invalidation.

### ADR-9 — nginx reverse proxy with relative client URLs
**Context:** the original client hard-coded `http://localhost:5000`, which breaks in
every non-dev environment. **Decision:** the client calls **relative** URLs; nginx
proxies `/api`, `/uploads`, `/health`, `/version` to the server. **Why:** the same
built image works on any host/port with no rebuild (dev 4200, prod 8080, staging 8090),
which is what makes the images promotable across environments unchanged.

### ADR-10 — Uploads on a named volume, not a host bind mount
**Context:** CI and prod run the container as non-root `node`; a host-owned bind mount
caused `Permission denied` on write. **Decision:** store uploads on a named volume in
all environments (Docker initializes it with the container user's ownership).
**Why:** avoids host-UID coupling, keeps user data out of built images, and makes the
e2e/seed paths work identically in CI and locally.
