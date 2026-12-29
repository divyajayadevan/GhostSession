import { execSync } from 'node:child_process';

// Creates the test database if it is missing and applies any new migrations.
// npm puts the prisma command on the PATH; going through npx again adds seconds.
export default function setup(): void {
  try {
    execSync('prisma migrate deploy', { stdio: 'pipe' });
  } catch (error) {
    throw new Error('Could not prepare the test database. Is `npm run db:up` running?', {
      cause: error,
    });
  }
}
