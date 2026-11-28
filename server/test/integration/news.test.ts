import request from 'supertest';
import { createApp } from '../../src/app';
import { adminAgent, adopterAgent } from '../helpers';

const app = createApp();

describe('news', () => {
  it('lists news (empty initially)', async () => {
    const res = await request(app).get('/api/news');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('lets an admin create news, then it is listed and fetchable', async () => {
    const admin = await adminAgent(app);
    const created = await admin.post('/api/news/create').send({ title: 'Hír', content: 'Tartalom' });
    expect(created.status).toBe(200);
    const newsId = created.body.newsId;

    const list = await request(app).get('/api/news');
    expect(list.body).toHaveLength(1);

    const one = await request(app).get(`/api/news/${newsId}`);
    expect(one.body.title).toBe('Hír');
  });

  it('forbids a non-admin from creating news (403)', async () => {
    const agent = await adopterAgent(app);
    const res = await agent.post('/api/news/create').send({ title: 'x', content: 'y' });
    expect(res.status).toBe(403);
  });
});
