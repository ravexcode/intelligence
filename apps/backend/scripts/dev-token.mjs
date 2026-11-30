// Mints a short-lived Supabase-compatible access token for LOCAL testing only.
//   pnpm --filter backend token:dev [user-uuid]
// Uses SUPABASE_JWT_SECRET (HS256), the same secret the local Docker DB/API use.
import { SignJWT } from 'jose';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to mint dev tokens in production.');
  process.exit(1);
}

const secret = process.env.SUPABASE_JWT_SECRET;
if (!secret) {
  console.error('SUPABASE_JWT_SECRET is not set (copy apps/backend/.env.example to .env).');
  process.exit(1);
}

const sub = process.argv[2] ?? '00000000-0000-4000-8000-000000000001';
const token = await new SignJWT({ role: 'authenticated', email: 'dev@localhost' })
  .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
  .setSubject(sub)
  .setAudience('authenticated')
  .setIssuedAt()
  .setExpirationTime('1h')
  .sign(new TextEncoder().encode(secret));

console.log(token);
