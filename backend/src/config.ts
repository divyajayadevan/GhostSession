export interface Config {
  port: number;
  jwtIssuer: string;
  jwtPrivateKeyPath: string;
  redisUrl: string;
}

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const required = (name: string): string => {
    const value = env[name];
    if (!value) throw new Error(`Set ${name} in .env (see .env.example)`);
    return value;
  };

  const port = Number(required('PORT'));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT in .env must be a number from 1 to 65535');
  }

  return {
    port,
    jwtIssuer: required('JWT_ISSUER'),
    jwtPrivateKeyPath: required('JWT_PRIVATE_KEY_PATH'),
    redisUrl: required('REDIS_URL'),
  };
}
