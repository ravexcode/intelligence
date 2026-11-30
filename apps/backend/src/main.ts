import { envSchema } from './config/env.js';
import { createApp } from './bootstrap.js';

// Local development: load .env if present (containers/CI inject real env vars).
if (process.env.NODE_ENV !== 'production') {
  try {
    process.loadEnvFile();
  } catch {
    // no .env file: rely on the environment
  }
}

const env = envSchema.parse(process.env);
const app = await createApp(env);

const server = app.getHttpServer();
server.keepAliveTimeout = 65_000; // above typical load balancer idle timeouts
server.headersTimeout = 66_000;

await app.listen(env.PORT, '0.0.0.0');
