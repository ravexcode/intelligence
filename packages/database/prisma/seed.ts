import 'dotenv/config';
import { createPrismaClient } from '../src/index.js';

// Deterministic local fixtures. Never run against production.
const DEV_USER_ID = '00000000-0000-4000-8000-000000000001';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Refusing to seed in production.');
}

const prisma = createPrismaClient({
  connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? '',
});

try {
  await prisma.profile.upsert({
    where: { id: DEV_USER_ID },
    update: {},
    create: { id: DEV_USER_ID, displayName: 'Dev User' },
  });
  const existing = await prisma.project.count({ where: { ownerId: DEV_USER_ID } });
  if (existing === 0) {
    await prisma.project.create({
      data: {
        ownerId: DEV_USER_ID,
        name: 'Intelligence',
        description: 'Proyecto de ejemplo creado por el seed local.',
      },
    });
  }
  console.log('Seed OK');
} finally {
  await prisma.$disconnect();
}
