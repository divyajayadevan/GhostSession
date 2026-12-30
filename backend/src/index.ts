import { existsSync, readFileSync } from 'node:fs';
import { createApp } from './app.js';
import { createTokenService } from './auth/tokens.js';
import { loadConfig } from './config.js';
import { createRedis } from './sessions/redis.js';
import { createSessionStore } from './sessions/session-store.js';

const { port, jwtIssuer, jwtPrivateKeyPath, redisUrl } = loadConfig(process.env);
if (!existsSync(jwtPrivateKeyPath)) {
  throw new Error(`No signing key at ${jwtPrivateKeyPath}. Run: npm run keys:create`);
}

const app = createApp({
  tokens: createTokenService(readFileSync(jwtPrivateKeyPath, 'utf8'), jwtIssuer),
  sessions: createSessionStore(createRedis(redisUrl)),
});

app.listen(port, (error) => {
  if (error) throw error;
  console.log(`SecureBank API listening on http://localhost:${port}`);
});
