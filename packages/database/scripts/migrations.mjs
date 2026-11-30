// Down migrations for Prisma (which only knows "up").
//   node scripts/migrations.mjs check            -> every migration folder has a down.sql
//   node scripts/migrations.mjs down [count=1]   -> run down.sql of the last N applied migrations
//   node scripts/migrations.mjs test             -> deploy, roll EVERYTHING back, verify empty, deploy again
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import 'dotenv/config';
import pg from 'pg';

const dir = join(import.meta.dirname, '..', 'prisma', 'migrations');
const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
const prisma = (...args) => execFileSync('pnpm', ['exec', 'prisma', ...args], { stdio: 'inherit' });

function folders() {
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

function check() {
  const missing = folders().filter((name) => !existsSync(join(dir, name, 'down.sql')));
  if (missing.length) {
    console.error(`Migrations without down.sql: ${missing.join(', ')}`);
    process.exit(1);
  }
  console.log(`All ${folders().length} migrations have a down.sql`);
}

async function query(sql) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query(sql)).rows;
  } finally {
    await client.end();
  }
}

async function applied() {
  const rows = await query(`
    SELECT migration_name FROM _prisma_migrations
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
    ORDER BY migration_name DESC`);
  return rows.map((r) => r.migration_name);
}

async function down(count) {
  const names = (await applied()).slice(0, count);
  for (const name of names) {
    console.log(`\n↩  Rolling back ${name}`);
    prisma('db', 'execute', '--file', join(dir, name, 'down.sql'));
    // `prisma migrate resolve --rolled-back` only accepts FAILED migrations, so the bookkeeping
    // row is removed directly: the next `migrate deploy` re-applies the migration.
    await query({
      text: 'DELETE FROM _prisma_migrations WHERE migration_name = $1',
      values: [name],
    });
  }
  if (!names.length) console.log('Nothing to roll back');
}

async function leftovers() {
  const rows = await query(`
    SELECT 'table ' || tablename AS obj FROM pg_tables
      WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
    UNION ALL
    SELECT 'type ' || t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public' AND t.typtype = 'e'
    UNION ALL
    SELECT 'schema ' || nspname FROM pg_namespace WHERE nspname = 'app'`);
  return rows.map((r) => r.obj);
}

const [command = 'check', arg] = process.argv.slice(2);
if (command === 'check') {
  check();
} else if (command === 'down') {
  await down(Number(arg ?? 1));
} else if (command === 'test') {
  check();
  prisma('migrate', 'deploy');
  await down(folders().length);
  const left = await leftovers();
  if (left.length) {
    console.error(`Rollback left objects behind: ${left.join(', ')}`);
    process.exit(1);
  }
  console.log('\n✔ Full rollback leaves a clean schema. Re-applying…');
  prisma('migrate', 'deploy');
  console.log('✔ Rollback test passed');
} else {
  console.error(`Unknown command "${command}"`);
  process.exit(1);
}
