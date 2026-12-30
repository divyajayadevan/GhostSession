import { createPrivateKey, createPublicKey, randomUUID } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';

export const ACCESS_TOKEN_SECONDS = 10 * 60;
const ALGORITHM = 'ES256';

export interface AccessTokenClaims {
  userId: string;
  sid: string;
  jti: string;
}

export interface TokenService {
  issue(claims: { userId: string; sid: string }): Promise<string>;
  /** Throws a jose error if the token is not one of ours or has expired. */
  verify(token: string): Promise<AccessTokenClaims>;
}

export function createTokenService(privateKeyPem: string, issuer: string): TokenService {
  const privateKey = createPrivateKey(privateKeyPem);
  const publicKey = createPublicKey(privateKey);

  return {
    issue({ userId, sid }) {
      return new SignJWT({ sid })
        .setProtectedHeader({ alg: ALGORITHM })
        .setSubject(userId)
        .setJti(randomUUID())
        .setIssuer(issuer)
        .setIssuedAt()
        .setExpirationTime(`${ACCESS_TOKEN_SECONDS}s`)
        .sign(privateKey);
    },

    async verify(token) {
      const { payload } = await jwtVerify<{ sub: string; sid: string; jti: string }>(
        token,
        publicKey,
        {
          issuer,
          // Fixed here so a forged token cannot choose a weaker algorithm for itself.
          algorithms: [ALGORITHM],
          requiredClaims: ['sub', 'sid', 'jti', 'iat', 'exp'],
        },
      );
      return { userId: payload.sub, sid: payload.sid, jti: payload.jti };
    },
  };
}
