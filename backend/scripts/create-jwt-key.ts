import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const path = process.env.JWT_PRIVATE_KEY_PATH;
if (!path) throw new Error('Set JWT_PRIVATE_KEY_PATH in .env (see .env.example)');

if (existsSync(path)) {
  // Replacing the key would make every token already issued invalid.
  console.log(`A signing key already exists at ${path}. Nothing was changed.`);
} else {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  mkdirSync(dirname(path), { recursive: true });
  // "wx" fails instead of overwriting if the file appears in the meantime.
  writeFileSync(path, privateKey.export({ type: 'pkcs8', format: 'pem' }), {
    flag: 'wx',
    mode: 0o600,
  });
  console.log(`Created the signing key at ${path}. Keep it private and never commit it.`);
}
