// Local development: load .env BEFORE importing the app (static ESM imports are evaluated first,
// and ConfigModule validates the environment while app.module.ts is being imported).
if (process.env.NODE_ENV !== 'production') {
  try {
    process.loadEnvFile();
  } catch {
    // no .env file: rely on the environment
  }
}

const { envSchema } = await import('./config/env.js');
const { createApp } = await import('./bootstrap.js');

const env = envSchema.parse(process.env);
const app = await createApp(env);

const server = app.getHttpServer();
server.keepAliveTimeout = 65_000; // above typical load balancer idle timeouts
server.headersTimeout = 66_000;

await app.listen(env.PORT, '0.0.0.0');
