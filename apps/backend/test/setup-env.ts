// Runs before any test file imports the app (ConfigModule validates env at import time).
import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');
process.env.NODE_ENV = 'test';
process.env.AUTH_DEV_LOGIN = 'true';
process.env.SWAGGER_ENABLED = 'false';
process.env.APP_URL = 'http://localhost:4200';
process.env.CORS_ORIGINS = 'http://localhost:4200';
process.env.GITHUB_WEBHOOK_SECRET = 'e2e-webhook-secret';
process.env.THROTTLE_LIMIT = '10000';
