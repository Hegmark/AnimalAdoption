import request from 'supertest';
import { createApp } from '../../src/app';

const app = createApp();

describe('GET /version', () => {
  it('reports the app version and commit', async () => {
    const res = await request(app).get('/version');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('version');
    expect(res.body).toHaveProperty('commit');
  });
});
