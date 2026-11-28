import { createApp } from '../../src/app';
import { adminAgent, adopterAgent, createAnimal } from '../helpers';

const app = createApp();

describe('adoption request management', () => {
  it('adopter sees their own requests; admin can delete one', async () => {
    const admin = await adminAgent(app);
    const animalId = (await createAnimal(admin)).body.animalId;
    const adopter = await adopterAgent(app);

    const created = await adopter.post('/api/adoption/create').send({ animalId, message: 'kérem', adoptionDate: '2026-12-01' });
    expect(created.status).toBe(201);
    const adReId = created.body.adReId;

    const mine = await adopter.get('/api/adoption/my-requests');
    expect(mine.status).toBe(200);
    expect(mine.body).toHaveLength(1);

    const one = await adopter.get(`/api/adoption/${adReId}`);
    expect(one.status).toBe(200);
    expect(one.body.adReId).toBe(adReId);

    const del = await admin.delete(`/api/adoption/${adReId}`);
    expect(del.status).toBe(200);
  });

  it("forbids viewing someone else's request (403)", async () => {
    const admin = await adminAgent(app);
    const animalId = (await createAnimal(admin)).body.animalId;
    const a1 = await adopterAgent(app, 'a1@example.com');
    const adReId = (await a1.post('/api/adoption/create').send({ animalId, message: 'm', adoptionDate: '2026-12-01' })).body.adReId;

    const a2 = await adopterAgent(app, 'a2@example.com');
    const res = await a2.get(`/api/adoption/${adReId}`);
    expect(res.status).toBe(403);
  });
});
