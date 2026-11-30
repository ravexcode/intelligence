// Copies the repo-root `brand/` (single source of truth: tokens + logo) into src/brand/
// because the Angular builder only reads assets/styles inside this project. src/brand/ is gitignored.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const from = join(import.meta.dirname, '..', '..', '..', 'brand');
const to = join(import.meta.dirname, '..', 'src', 'brand');
if (!existsSync(from)) {
  console.error(`brand/ not found at ${from}`);
  process.exit(1);
}
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log('brand/ synced into src/brand/');
