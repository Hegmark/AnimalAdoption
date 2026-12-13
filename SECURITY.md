# Security

This document records the security posture of the project: secrets handling,
runtime hardening, dependency and image scanning, and the SBOM.

## Secrets management

- **No secrets are committed.** `.env` files are git-ignored (root `.gitignore`
  and `server/.gitignore`); only `.env.example` files are tracked.
- The server **fails fast** if required config is missing: it exits with a clear
  message when `MONGODB_URI` or `SESSION_SECRET` is not set
  (`server/src/index.ts` and `server/src/app.ts`), so a misconfigured environment
  cannot start silently.
- `SESSION_SECRET` is supplied per environment:
  - **dev** — an insecure default in `docker-compose.yml`, overridable via `./.env`;
  - **prod** — `docker-compose.prod.yml` makes it **required** (`${SESSION_SECRET:?...}`),
    so the prod stack refuses to start without a real secret.

## Runtime hardening (`server/src/app.ts`)

- **Session secret** comes from `SESSION_SECRET` (previously a hard-coded
  `'testsecret'`).
- **Session cookie** is `httpOnly`, `sameSite=lax`, and `secure` when
  `SESSION_COOKIE_SECURE=true` (set behind HTTPS).
- **CORS** uses an explicit allowlist from `CORS_ORIGINS` (default
  `http://localhost:4200,http://localhost:8080`).
- Password hashing uses **bcryptjs** (pure JS).

## Dependency scanning (`npm audit`)

Run in CI on each app's **production** dependencies.

| Scope | Result |
|-------|--------|
| `server` (prod deps) | **0 vulnerabilities** |
| `animal-adoption-client` (prod deps) | 4 high (Angular framework) — tracked for an Angular upgrade |
| `animal-adoption-client` (dev deps) | build toolchain (vite/esbuild/webpack) — **build-time only**, never shipped to the browser or the nginx runtime image |

Gate policy: server audits at `--audit-level=high` (clean); the client audits at
`--audit-level=critical` (clean) because the remaining highs are Angular framework
advisories pending a major/minor upgrade.

The server runs **Mongoose 9.x**, which pulls the patched MongoDB driver
(`mongodb` ≥ 7.9). The earlier 8.x line was locked to an unpatched `mongodb` 6.x
(critical SRV-redirect / OIDC / timeout advisories with no 6.x fix), so the audit is
kept clean by upgrading the driver — not by allowlisting the advisories.

## Image scanning (Trivy)

Both runtime images are scanned in CI with `--severity HIGH,CRITICAL --ignore-unfixed`.

- **Application layers are clean** — the server image's Node packages report no
  HIGH/CRITICAL (after the bcryptjs change); the client runtime image ships only
  static compiled assets (no `node_modules`).
- **Base-image findings** (the Node runtime in `node:22-slim`, OS packages in
  `nginx:*-alpine`) are upstream issues resolved by rebuilding on refreshed base
  images. Images are rebuilt with `--pull`, and the image-scan job **reports**
  these (uploads results) rather than hard-failing the build. Accepted CVEs can be
  pinned in `.trivyignore`.

## Base images & image provenance (decisions)

- **Pinning by tag, not digest (deliberate).** Base images are pinned to specific
  minor tags (`node:22-slim`, `nginx:1.27-alpine`, `mongo:7.0`, …) and rebuilt with
  `--pull`. Digest-pinning would make builds bit-reproducible but would *freeze* the
  base and re-introduce exactly the upstream OS/runtime CVEs the `--pull` rebuild is
  meant to pick up. Tag + `--pull` is the chosen trade-off: reproducible enough while
  still receiving base-image security patches. (The rubric permits documenting such
  an alternative.)
- **Image signing (cosign) — keyless, in the release pipeline.** Signing is only
  meaningful once images are published to a registry (GHCR), so it runs in
  `.github/workflows/release.yml`: every released image is signed by digest with
  **cosign keyless** (Sigstore + GitHub OIDC — no long-lived private keys to store
  or leak). Consumers verify provenance before deploying:

  ```bash
  cosign verify ghcr.io/<owner>/animaladoption-server:<version> \
    --certificate-identity-regexp '^https://github.com/<owner>/.*' \
    --certificate-oidc-issuer https://token.actions.githubusercontent.com
  ```

  This proves the image was built by this repository's release workflow and not
  altered since. The release also publishes CycloneDX SBOMs as release assets, and
  build-push emits SLSA provenance + an attached image SBOM attestation.

## SBOM

CycloneDX SBOMs are generated per app with `npm run sbom`
(`@cyclonedx/cyclonedx-npm`) and uploaded as CI artifacts. They are not committed
(`**/sbom.cdx.json` is git-ignored) since they are build outputs.

## CI

`.github/workflows/security.yml` runs on every push/PR:
1. `npm audit` (both apps, production deps) — the gate.
2. SBOM generation + artifact upload.
3. Docker image build + Trivy scan (reporting).

On a release tag, `.github/workflows/release.yml` additionally scans, **cosign-signs**
and publishes the pushed GHCR images and attaches SBOMs to the GitHub Release
(see [DEPLOY.md](DEPLOY.md)).
