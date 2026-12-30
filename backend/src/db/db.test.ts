import { execFileSync } from 'node:child_process';
import bcrypt from 'bcrypt';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { db } from './client.js';

const runSeed = () => execFileSync(process.execPath, ['--import', 'tsx', 'prisma/seed.ts']);

// Other test files share this database, so only look at and clear the demo rows.
const demoUser = { email: { endsWith: '@securebank.test' } };

const countRows = async () => ({
  users: await db.user.count({ where: demoUser }),
  accounts: await db.account.count({ where: { user: demoUser } }),
  transactions: await db.transaction.count({ where: { from: { user: demoUser } } }),
});

beforeAll(async () => {
  const [row] = await db.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (!row?.name.endsWith('_test')) throw new Error('Refusing to clear a non-test database');

  await db.transaction.deleteMany({ where: { from: { user: demoUser } } });
  await db.account.deleteMany({ where: { user: demoUser } });
  await db.user.deleteMany({ where: demoUser });
  runSeed();
}, 30_000);

afterAll(() => db.$disconnect());

it('seeds two customers with two accounts each, and one admin', async () => {
  const users = await db.user.findMany({
    where: demoUser,
    include: { accounts: true },
    orderBy: { email: 'asc' },
  });

  expect(users.map((user) => [user.email, user.role, user.accounts.length])).toEqual([
    ['admin@securebank.test', 'admin', 0],
    ['asha@securebank.test', 'user', 2],
    ['rahul@securebank.test', 'user', 2],
  ]);
});

it('stores passwords as bcrypt hashes', async () => {
  const user = await db.user.findUniqueOrThrow({ where: { email: 'asha@securebank.test' } });

  expect(user.passwordHash).not.toContain(process.env.SEED_USER_PASSWORD);
  expect(await bcrypt.compare(process.env.SEED_USER_PASSWORD!, user.passwordHash)).toBe(true);
});

it('does not duplicate data or reset balances when seeded again', async () => {
  const where = { accountNumber: '100000000001' };
  const before = await countRows();
  await db.account.update({ where, data: { balancePaise: 123 } });

  runSeed();

  expect(await countRows()).toEqual(before);
  expect((await db.account.findUniqueOrThrow({ where })).balancePaise).toBe(123);
}, 30_000);

it('rejects a duplicate email', async () => {
  const data = { email: 'asha@securebank.test', name: 'Copy', passwordHash: 'x' };

  await expect(db.user.create({ data })).rejects.toMatchObject({ code: 'P2002' });
});

it('rejects a negative balance', async () => {
  const update = db.account.update({
    where: { accountNumber: '100000000001' },
    data: { balancePaise: -1 },
  });

  await expect(update).rejects.toThrow('accounts_balance_not_negative');
});

it.each([0, -100])('rejects a transfer of %i paise', async (amountPaise) => {
  const [from, to] = await db.account.findMany({ where: { user: demoUser }, take: 2 });
  const create = db.transaction.create({
    data: { fromAccountId: from!.id, toAccountId: to!.id, amountPaise },
  });

  await expect(create).rejects.toThrow('transactions_amount_positive');
});
