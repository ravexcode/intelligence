// Prints fresh random local keys. Never commit the output.
import { randomBytes } from 'node:crypto';
const b64 = () => randomBytes(32).toString('base64');
console.log(`ENCRYPTION_KEKS=kek-v1:${b64()}`);
console.log('ENCRYPTION_ACTIVE_KEK_ID=kek-v1');
console.log(`BLIND_INDEX_KEY=${b64()}`);
