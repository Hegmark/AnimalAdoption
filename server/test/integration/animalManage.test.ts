import request from 'supertest';
import { createApp } from '../../src/app';
import { adminAgent, createAnimal } from '../helpers';

const app = createApp();

describe('animal management', () => {
  it('admin can update an animal', async () => {
    const admin = await adminAgent(app);
    const animalId = (await createAnimal(admin)).body.animalId;

    const upd = await admin.put(`/api/animals/update/${animalId}`).send({ name: 'Buksi' });
    expect(upd.status).toBe(200);
    expect(upd.body.name).toBe('Buksi');
  });

  it('admin can delete an animal', async () => {
    const admin = await adminAgent(app);
    const animalId = (await createAnimal(admin)).body.animalId;

    const del = await admin.delete(`/api/animals/${animalId}`);
    expect(del.status).toBe(200);

    const after = await request(app).get(`/api/animals/${animalId}`);
    expect(after.status).toBe(404);
  });
});
