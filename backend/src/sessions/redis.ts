import { Redis } from 'ioredis';

export function createRedis(url: string): Redis {
  // Fail quickly when Redis is down, so requests are refused instead of left hanging.
  const redis = new Redis(url, {
    connectTimeout: 2000,
    commandTimeout: 2000,
    maxRetriesPerRequest: 1,
  });
  // Without a listener, ioredis prints a full stack trace for every reconnect attempt.
  redis.on('error', (error) => console.error(`Redis: ${error.message}`));
  return redis;
}
