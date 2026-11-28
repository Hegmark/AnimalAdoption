import request from 'supertest';
import { Express } from 'express';
import { User } from '../src/models/User';

// Logs in a freshly-created admin and returns a cookie-bearing agent.
export async function adminAgent(app: Express) {
  const agent = request.agent(app);
  await new User({ username: 'admin', email: 'admin@example.com', passwordHash: 'adminpw', role: 'admin', favorites: [] }).save();
  await agent.post('/api/user/login').type('form').send({ email: 'admin@example.com', password: 'adminpw' });
  return agent;
}

// Registers + logs in an adopter and returns a cookie-bearing agent.
export async function adopterAgent(app: Express, email = 'adopter@example.com') {
  const agent = request.agent(app);
  await agent.post('/api/user/register').type('form').send({ username: email, email, password: 'pw123456' });
  await agent.post('/api/user/login').type('form').send({ email, password: 'pw123456' });
  return agent;
}

// Creates an animal via the admin agent (no image) and returns the response.
export function createAnimal(agent: ReturnType<typeof request.agent>, name = 'Rex') {
  return agent.post('/api/animals/create')
    .field('name', name).field('species', 'Kutya').field('breed', 'Keverék')
    .field('age', '3').field('description', 'd').field('temperament', 't')
    .field('healthInfo', 'h').field('available', 'true');
}
