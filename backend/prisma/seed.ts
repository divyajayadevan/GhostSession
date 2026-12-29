import bcrypt from 'bcrypt';
import { db } from '../src/db/client.js';

const BCRYPT_ROUNDS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

const customers = [
  {
    email: 'asha@securebank.test',
    name: 'Asha Menon',
    accounts: [
      { accountNumber: '100000000001', type: 'savings', balancePaise: 85_000_00 },
      { accountNumber: '100000000002', type: 'current', balancePaise: 24_500_00 },
    ],
  },
  {
    email: 'rahul@securebank.test',
    name: 'Rahul Nair',
    accounts: [
      { accountNumber: '100000000003', type: 'savings', balancePaise: 62_300_00 },
      { accountNumber: '100000000004', type: 'current', balancePaise: 15_750_00 },
    ],
  },
] as const;

const transfers = [
  {
    from: '100000000001',
    to: '100000000003',
    amountPaise: 2_500_00,
    note: 'Rent share',
    daysAgo: 28,
  },
  { from: '100000000003', to: '100000000001', amountPaise: 450_00, note: 'Lunch', daysAgo: 25 },
  {
    from: '100000000001',
    to: '100000000002',
    amountPaise: 5_000_00,
    note: 'To current account',
    daysAgo: 21,
  },
  { from: '100000000004', to: '100000000002', amountPaise: 1_200_00, note: 'Books', daysAgo: 18 },
  {
    from: '100000000002',
    to: '100000000003',
    amountPaise: 799_00,
    note: 'Movie tickets',
    daysAgo: 14,
  },
  {
    from: '100000000003',
    to: '100000000004',
    amountPaise: 3_000_00,
    note: 'To current account',
    daysAgo: 12,
  },
  {
    from: '100000000001',
    to: '100000000003',
    amountPaise: 2_500_00,
    note: 'Electricity bill',
    daysAgo: 9,
  },
  {
    from: '100000000003',
    to: '100000000001',
    amountPaise: 1_150_00,
    note: 'Groceries',
    daysAgo: 6,
  },
  { from: '100000000002', to: '100000000004', amountPaise: 640_50, note: 'Cab fare', daysAgo: 3 },
  { from: '100000000004', to: '100000000001', amountPaise: 300_00, note: 'Coffee', daysAgo: 1 },
];

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} in .env (see .env.example)`);
  return value;
}

async function seed(): Promise<void> {
  const userHash = await bcrypt.hash(requireEnv('SEED_USER_PASSWORD'), BCRYPT_ROUNDS);
  const adminHash = await bcrypt.hash(requireEnv('SEED_ADMIN_PASSWORD'), BCRYPT_ROUNDS);

  // All or nothing. Existing balances are kept, so seeding again never undoes a transfer.
  await db.$transaction(async (tx) => {
    const accountIds = new Map<string, string>();

    for (const { accounts, email, name } of customers) {
      const user = await tx.user.upsert({
        where: { email },
        update: { passwordHash: userHash },
        create: { email, name, passwordHash: userHash },
      });
      for (const account of accounts) {
        const saved = await tx.account.upsert({
          where: { accountNumber: account.accountNumber },
          update: {},
          create: { ...account, userId: user.id },
        });
        accountIds.set(saved.accountNumber, saved.id);
      }
    }

    await tx.user.upsert({
      where: { email: 'admin@securebank.test' },
      update: { passwordHash: adminHash },
      create: {
        email: 'admin@securebank.test',
        name: 'SecureBank Admin',
        role: 'admin',
        passwordHash: adminHash,
      },
    });

    // Fixed ids let skipDuplicates recognise transfers from an earlier run.
    await tx.transaction.createMany({
      data: transfers.map(({ from, to, amountPaise, note, daysAgo }, index) => ({
        id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
        fromAccountId: accountIds.get(from)!,
        toAccountId: accountIds.get(to)!,
        amountPaise,
        note,
        createdAt: new Date(Date.now() - daysAgo * DAY_MS),
      })),
      skipDuplicates: true,
    });
  });

  console.log('Demo users, accounts and transfers are ready.');
}

try {
  await seed();
} finally {
  await db.$disconnect();
}
