// Phase 0 — idempotent database seed.
// Creates admin + adopter users, a few sample animals, and a news item so a fresh
// (containerized) MongoDB is immediately usable, without hand-editing roles.
//
// Run with:  npm run seed   (server/.env must point MONGODB_URI at the DB)
//
// Safe to re-run: it only inserts what is missing.

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import fs from 'fs/promises';
import path from 'path';
import { User } from './models/User';
import { Animal } from './models/Animal';
import { News } from './models/News';
import { processUploadedImages } from './imageProcessing';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) {
  console.error('MONGODB_URI is not set. Copy server/.env.example to server/.env, or set it in the environment.');
  process.exit(1);
}

// Dev-only default credentials. Not secrets — meant to be changed; they exist so a
// fresh environment has working admin and adopter logins out of the box.
const SEED_USERS: { username: string; email: string; password: string; role: 'admin' | 'adopter' }[] = [
  { username: 'admin', email: 'admin@example.com', password: 'admin123', role: 'admin' },
  { username: 'user',  email: 'user@example.com',  password: 'user123',  role: 'adopter' },
];

// Source images live under assets/seed so they are baked into the image and
// available regardless of the (possibly empty) uploads volume. Each is run
// through the same processing pipeline as a real upload.
const SEED_IMAGES_DIR = path.resolve(__dirname, '../assets/seed');

const sampleAnimals = [
  {
    name: 'Mancs', species: 'Kutya', breed: 'Keverék', age: 3,
    description: 'Barátságos és energikus kutya, aki egy aktív családot keres.',
    temperament: 'Játékos', healthInfo: 'Oltva, ivartalanítva.',
    sourceImage: '1746207978517-mancs.jpg', available: true
  },
  {
    name: 'Cirmos', species: 'Macska', breed: 'Európai rövidszőrű', age: 2,
    description: 'Nyugodt lakásmacska, aki imádja a napsütötte ablakpárkányokat.',
    temperament: 'Nyugodt', healthInfo: 'Oltva, féregtelenítve.',
    sourceImage: '1746208054272-cirmos.png', available: true
  },
  {
    name: 'Bodri', species: 'Kutya', breed: 'Puli', age: 5,
    description: 'Hűséges őrző, jól kijön a gyerekekkel.',
    temperament: 'Védelmező', healthInfo: 'Oltva.',
    sourceImage: '1746208105248-bodri.jpg', available: true
  },
  {
    name: 'Nyuszi', species: 'Nyúl', breed: 'Törpe', age: 1,
    description: 'Kicsi, kíváncsi nyúl, aki gyengéd otthonra vágyik.',
    temperament: 'Félénk', healthInfo: 'Egészséges.',
    sourceImage: '1746208165159-nyuszi.jpg', available: true
  }
];

async function seed(uri: string) {
  await mongoose.connect(uri);
  console.log(`Seeding ${uri} ...`);

  // Users (admin + adopter)
  for (const u of SEED_USERS) {
    const existing = await User.findOne({ email: u.email });
    if (!existing) {
      await new User({
        username: u.username,
        email: u.email,
        passwordHash: u.password, // hashed by the User pre-save hook
        role: u.role,
        favorites: []
      }).save();
      console.log(`  + ${u.role} user created (${u.email} / ${u.password})`);
    } else {
      console.log(`  = ${u.role} user already exists, skipping`);
    }
  }

  // Animals
  const animalCount = await Animal.countDocuments();
  if (animalCount === 0) {
    for (const { sourceImage, ...fields } of sampleAnimals) {
      const buffer = await fs.readFile(path.join(SEED_IMAGES_DIR, sourceImage));
      const { images, thumbnail } = await processUploadedImages([{ buffer, originalname: sourceImage }]);
      await new Animal({
        ...fields,
        images,
        thumbnail,
        createdAt: new Date()
      }).save(); // save() so animalId auto-increments
    }
    console.log(`  + ${sampleAnimals.length} sample animals created (images processed)`);
  } else {
    console.log(`  = ${animalCount} animals already present, skipping`);
  }

  // News
  const newsCount = await News.countDocuments();
  if (newsCount === 0) {
    await new News({
      title: 'Üdvözlünk az Állatörökbefogadási Platformon',
      content: 'Böngéssz állataink között, és nyújts be egy örökbefogadási kérelmet, hogy elkezdhesd!'
    }).save();
    console.log('  + sample news item created');
  } else {
    console.log(`  = ${newsCount} news items already present, skipping`);
  }

  await mongoose.disconnect();
  console.log('Seed complete.');
}

seed(MONGODB_URI).catch(async (err) => {
  console.error('Seed failed:', err);
  await mongoose.disconnect();
  process.exit(1);
});
