import { createApp } from '../../src/app';
import { adminAgent, adopterAgent, createAnimal } from '../helpers';

const app = createApp();

describe('favorites & meetings', () => {
  it('adopter can add, list and remove a favorite', async () => {
    const admin = await adminAgent(app);
    const animalId = (await createAnimal(admin)).body.animalId;
    const adopter = await adopterAgent(app);

    const add = await adopter.post(`/api/user/favorites/${animalId}`).send({});
    expect(add.status).toBe(200);

    const list = await adopter.get('/api/user/favorites');
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);

    const del = await adopter.delete(`/api/user/favorites/${animalId}`);
    expect(del.status).toBe(200);

    const after = await adopter.get('/api/user/favorites');
    expect(after.body).toHaveLength(0);
  });

  it('adopter can schedule and list a meeting', async () => {
    const admin = await adminAgent(app);
    const animalId = (await createAnimal(admin)).body.animalId;
    const adopter = await adopterAgent(app);

    const create = await adopter.post('/api/user/meetings').send({ animalId, date: '2026-12-20' });
    expect(create.status).toBe(200);

    const list = await adopter.get('/api/user/meetings');
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
  });

  it('admin can list all upcoming meetings', async () => {
    const admin = await adminAgent(app);
    const animalId = (await createAnimal(admin)).body.animalId;
    const adopter = await adopterAgent(app);
    await adopter.post('/api/user/meetings').send({ animalId, date: '2030-01-01' });

    const res = await admin.get('/api/user/meetings-all');
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThanOrEqual(1);
  });
});
