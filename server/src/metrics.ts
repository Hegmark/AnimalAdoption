import client from 'prom-client';
import mongoose from 'mongoose';
import { Request, Response, NextFunction } from 'express';

// Single registry with Node/process defaults plus our custom metrics.
export const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
  registers: [register],
});

// Business metrics.
export const adoptionRequestsCreatedTotal = new client.Counter({
  name: 'adoption_requests_created_total',
  help: 'Number of adoption requests submitted',
  registers: [register],
});
export const adoptionsApprovedTotal = new client.Counter({
  name: 'adoptions_approved_total',
  help: 'Number of adoption requests approved',
  registers: [register],
});
export const imagesProcessedTotal = new client.Counter({
  name: 'images_processed_total',
  help: 'Number of animal images processed',
  registers: [register],
});

// Database availability, sampled at scrape time.
export const mongoUp = new client.Gauge({
  name: 'mongodb_up',
  help: '1 if the MongoDB connection is ready, otherwise 0',
  registers: [register],
  collect() {
    this.set(mongoose.connection.readyState === 1 ? 1 : 0);
  },
});

// Times every request and records it under its route template (not the raw path,
// to avoid high-cardinality labels from id parameters).
export function metricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const end = httpRequestDuration.startTimer();
  res.on('finish', () => {
    const route = ((req.baseUrl || '') + (req.route?.path || '')) || req.path || 'unknown';
    end({ method: req.method, route, status_code: String(res.statusCode) });
  });
  next();
}

export async function metricsHandler(_req: Request, res: Response): Promise<void> {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
}
