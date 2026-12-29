import { createPublicKey, generateKeyPairSync } from 'node:crypto';
import { decodeJwt, SignJWT, UnsecuredJWT } from 'jose';
import { afterEach, expect, it, vi } from 'vitest';
import { createTokenService } from './tokens.js';

const newKey = () =>
  generateKeyPairSync('ec', { namedCurve: 'P-256' })
    .privateKey.export({ type: 'pkcs8', format: 'pem' })
    .toString();

const key = newKey();
const tokens = createTokenService(key, 'ghostsession');
const claims = { userId: 'user-1', sid: 'session-1' };

afterEach(() => {
  vi.useRealTimers();
});

it('accepts a token it issued', async () => {
  expect(await tokens.verify(await tokens.issue(claims))).toMatchObject(claims);
});

it('gives each token its own id and a 10 minute life', async () => {
  const first = decodeJwt(await tokens.issue(claims));
  const second = decodeJwt(await tokens.issue(claims));

  expect(first.jti).not.toBe(second.jti);
  expect(first.exp! - first.iat!).toBe(600);
});

it('rejects a token after it expires', async () => {
  vi.useFakeTimers();
  const token = await tokens.issue(claims);

  vi.advanceTimersByTime(9 * 60 * 1000);
  await expect(tokens.verify(token)).resolves.toMatchObject(claims);

  vi.advanceTimersByTime(61 * 1000);
  await expect(tokens.verify(token)).rejects.toMatchObject({ code: 'ERR_JWT_EXPIRED' });
});

it('rejects a token whose contents were changed', async () => {
  const [header, , signature] = (await tokens.issue(claims)).split('.');
  const payload = Buffer.from(
    JSON.stringify({ ...decodeJwt(await tokens.issue(claims)), sub: 'someone-else' }),
  ).toString('base64url');

  await expect(tokens.verify(`${header}.${payload}.${signature}`)).rejects.toMatchObject({
    code: 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED',
  });
});

it('rejects a token signed with another key', async () => {
  const forged = await createTokenService(newKey(), 'ghostsession').issue(claims);

  await expect(tokens.verify(forged)).rejects.toThrow();
});

it('rejects a token from another issuer', async () => {
  const other = await createTokenService(key, 'another-app').issue(claims);

  await expect(tokens.verify(other)).rejects.toMatchObject({
    code: 'ERR_JWT_CLAIM_VALIDATION_FAILED',
  });
});

it('rejects unsigned tokens and tokens signed with our public key as a password', async () => {
  const fill = <T extends UnsecuredJWT | SignJWT>(jwt: T) =>
    jwt
      .setSubject('user-1')
      .setJti('x')
      .setIssuer('ghostsession')
      .setIssuedAt()
      .setExpirationTime('5m');
  const publicPem = createPublicKey(key).export({ type: 'spki', format: 'pem' });

  const unsigned = (fill(new UnsecuredJWT({ sid: 's' })) as UnsecuredJWT).encode();
  const confused = await (fill(new SignJWT({ sid: 's' })) as SignJWT)
    .setProtectedHeader({ alg: 'HS256' })
    .sign(Buffer.from(publicPem));

  await expect(tokens.verify(unsigned)).rejects.toThrow();
  await expect(tokens.verify(confused)).rejects.toMatchObject({ code: 'ERR_JOSE_ALG_NOT_ALLOWED' });
});

it('rejects text that is not a token', async () => {
  await expect(tokens.verify('hello')).rejects.toThrow();
});
