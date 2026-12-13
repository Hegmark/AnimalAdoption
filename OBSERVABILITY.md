# Observability

Logging, metrics, a dashboard, and the service's SLIs/SLOs.

## Running the monitoring stack

Everything (logs, metrics, Prometheus, Grafana) starts with the normal stack:

```bash
docker compose up -d --build
```

- **Prometheus** → http://localhost:9090 — a time-series database that *scrapes*
  `server:5000/metrics` every 15s and stores the samples. This is the raw
  query/collection UI (no pre-built charts); `Status → Targets` shows whether the
  `server` target is **UP**.
- **Grafana** → http://localhost:3000 (anonymous, no login) — the *visual*
  dashboard, reading from Prometheus. Opens the provisioned
  **"Animal Adoption — overview"** dashboard with request rate, p95 latency, the
  5xx error ratio and the business counters.

> If Prometheus/Grafana looks empty: data only appears **after some traffic** and
> once the first 15s scrape has run. The ready-made charts live in **Grafana**
> (:3000), not in the Prometheus UI (:9090).

## Logging

Structured JSON logs via **pino** + **pino-http** (`server/src/logger.ts`): one line
per HTTP request with method, path, status and response time, plus app logs.
Level is set with `LOG_LEVEL` (default `info`; tests run `silent`).

## Metrics

Exposed at `GET /metrics` in Prometheus format (`server/src/metrics.ts`):

| Metric | Type | Meaning |
|--------|------|---------|
| `http_request_duration_seconds` | histogram | request latency, labelled by `method`, `route`, `status_code` |
| `adoption_requests_created_total` | counter | adoption requests submitted |
| `adoptions_approved_total` | counter | adoption requests approved |
| `images_processed_total` | counter | animal images processed |
| `mongodb_up` | gauge | 1 if the MongoDB connection is ready, else 0 |
| `process_*`, `nodejs_*` | gauges/counters | default Node/process metrics |

## SLIs & SLOs

| SLI | Definition (PromQL) | SLO |
|-----|---------------------|-----|
| **Availability** | non-5xx ratio: `sum(rate(http_request_duration_seconds_count{status_code!~"5.."}[5m])) / sum(rate(http_request_duration_seconds_count[5m]))` | ≥ 99% over 28 days |
| **Latency** | p95 of API requests: `histogram_quantile(0.95, sum(rate(http_request_duration_seconds_bucket[5m])) by (le))` | p95 < 300 ms |

**Error budget:** a 99% availability SLO allows ~1% of requests to fail — roughly
7 hours of full downtime per 28-day window. Sustained 5xx error-ratio above the
budget is the signal to stop shipping features and stabilise.

## Dashboard panels

Request rate by route · p95 latency · 5xx error ratio · adoptions approved ·
images processed. Dashboard JSON is provisioned from
`monitoring/grafana/dashboards/animaladoption.json` (version-controlled, not
hand-built at demo time).
