import request from 'supertest';
import { createApp } from '../../src/app';

const app = createApp();

describe('GET /metrics', () => {
  it('exposes Prometheus metrics (HTTP histogram + process defaults)', async () => {
    // Generate a request so the HTTP histogram has a sample.
    await request(app).get('/api/animals');

    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.text).toContain('http_request_duration_seconds');
    expect(res.text).toContain('process_cpu_user_seconds_total');
    expect(res.text).toContain('mongodb_up');
  });
});
