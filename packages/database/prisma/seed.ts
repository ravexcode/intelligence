import 'dotenv/config';
import {
  blindIndex,
  encrypt,
  keyVersion,
  normalizeEmail,
  parseKeyring,
  parseSecretKey,
} from '@intelligence/crypto';
import { createPrismaClient } from '../src/index.js';

// FICTITIOUS local data only (docs/database.md: never real data in local, seeds or tests).
if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed in production.');

const env = (name: string) => {
  const value = process.env[name];
  if (!value)
    throw new Error(`${name} is required to seed (run \`pnpm setup:local\` at the repo root)`);
  return value;
};

const keyring = parseKeyring(env('ENCRYPTION_KEKS'), env('ENCRYPTION_ACTIVE_KEK_ID'));
const bidxKey = parseSecretKey(env('BLIND_INDEX_KEY'), 'BLIND_INDEX_KEY');
const prisma = createPrismaClient({ connectionString: env('DIRECT_URL') });

const DEV_USER_ID = '00000000-0000-7000-8000-000000000001';
const DEV_ORG_ID = '00000000-0000-7000-8000-0000000000a1';
const DEV_PROJECT_ID = '00000000-0000-7000-8000-0000000000b1';
const DEV_REPO_ID = '00000000-0000-7000-8000-0000000000c1';

try {
  for (const [keyId] of keyring.keys) {
    await prisma.encryptionKey.upsert({
      where: { keyId },
      update: {},
      create: {
        keyId,
        version: keyVersion(keyId),
        algorithm: 'AES-256-GCM/envelope-v1',
        status: keyId === keyring.activeKeyId ? 'active' : 'decrypt_only',
      },
    });
  }

  const email = normalizeEmail('dev@intelligence.local');
  const envelope = encrypt(keyring, email, `users.email:${DEV_USER_ID}`);
  await prisma.user.upsert({
    where: { id: DEV_USER_ID },
    update: {},
    create: {
      id: DEV_USER_ID,
      authProvider: 'github',
      providerUserId: 'dev:dev-user', // same identity as POST /auth/dev-login {username:'dev-user'}
      username: 'dev-user',
      emailEncrypted: new Uint8Array(envelope.bytes),
      emailKeyId: envelope.keyId,
      emailBlindIndex: new Uint8Array(blindIndex(bidxKey, 'users.email', email)),
    },
  });

  await prisma.organization.upsert({
    where: { id: DEV_ORG_ID },
    update: {},
    create: { id: DEV_ORG_ID, slug: 'dev-user', name: 'Dev User', ownerId: DEV_USER_ID },
  });
  await prisma.organizationMember.upsert({
    where: { organizationId_userId: { organizationId: DEV_ORG_ID, userId: DEV_USER_ID } },
    update: {},
    create: { organizationId: DEV_ORG_ID, userId: DEV_USER_ID, role: 'owner' },
  });
  await prisma.project.upsert({
    where: { id: DEV_PROJECT_ID },
    update: {},
    create: {
      id: DEV_PROJECT_ID,
      organizationId: DEV_ORG_ID,
      name: 'Intelligence Web',
      description: 'Proyecto ficticio del seed local.',
    },
  });
  await prisma.repo.upsert({
    where: { id: DEV_REPO_ID },
    update: {},
    create: {
      id: DEV_REPO_ID,
      organizationId: DEV_ORG_ID,
      projectId: DEV_PROJECT_ID,
      provider: 'github',
      externalId: '1000001',
      fullName: 'example-org/example-repo',
    },
  });
  if ((await prisma.issue.count({ where: { projectId: DEV_PROJECT_ID } })) === 0) {
    await prisma.issue.createMany({
      data: [
        { title: 'Configurar CI del repo', status: 'in_progress' as const },
        { title: 'Pantalla de issues con filtros', status: 'open' as const },
        { title: 'Revisión de la puerta de merge', status: 'in_review' as const },
      ].map((issue) => ({
        ...issue,
        organizationId: DEV_ORG_ID,
        projectId: DEV_PROJECT_ID,
        repoId: DEV_REPO_ID,
        createdById: DEV_USER_ID,
        origin: 'system' as const,
      })),
    });
  }
  console.log('Seed OK (fictitious data)');
} finally {
  await prisma.$disconnect();
}
