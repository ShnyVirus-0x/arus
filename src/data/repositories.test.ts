/**
 * Test integrasi lapisan data: model, decorator, repository, dan seed dijalankan
 * sungguhan di database WatermelonDB (adapter LokiJS di memori; di iPhone memakai SQLite).
 */
import { firstValueFrom } from 'rxjs';

import { computeBalances } from '@/features/accounts/balance';

jest.mock('@/db', () => {
  const { Database } = jest.requireActual('@nozbe/watermelondb');
  const LokiJSAdapter = jest.requireActual('@nozbe/watermelondb/adapters/lokijs').default;
  const { schema } = jest.requireActual('@/db/schema');
  const { migrations } = jest.requireActual('@/db/migrations');
  const { modelClasses } = jest.requireActual('@/db/models');
  jest.requireActual('@nozbe/watermelondb/utils/common/logger').default.silence();
  const adapter = new LokiJSAdapter({
    schema,
    migrations,
    useWebWorker: false,
    useIncrementalIndexedDB: false,
    dbName: 'arus-test',
    // Tanpa autosave: murni di memori, sehingga Jest bisa selesai bersih.
    extraLokiOptions: { autosave: false },
  });
  return { database: new Database({ adapter, modelClasses }) };
});

// Import setelah mock agar memakai database uji.
// eslint-disable-next-line import/first
import {
  createTransaction,
  deleteTransaction,
  observeAccounts,
  observeAllTransactions,
  observeCategories,
  observeTransactionsBetween,
  reconcileAccountBalance,
  setBudget,
  observeBudgets,
  ValidationError,
} from './repositories';
// eslint-disable-next-line import/first
import { ensureSeeded } from './seed';

const accountsNow = () => firstValueFrom(observeAccounts());
const txsNow = () => firstValueFrom(observeAllTransactions());

beforeAll(async () => {
  await ensureSeeded();
  await ensureSeeded(); // idempoten
});

describe('seed', () => {
  it('membuat akun & kategori bawaan tepat sekali', async () => {
    const accounts = await accountsNow();
    expect(accounts.map((a) => a.name)).toEqual(['Mandiri', 'Tunai', 'DANA', 'OVO']);
    expect(accounts.find((a) => a.name === 'DANA')?.isHiddenOnHome).toBe(true);
    const categories = await firstValueFrom(observeCategories());
    expect(categories).toHaveLength(13);
  });
});

describe('transaksi & saldo', () => {
  it('menyimpan transaksi dan field terbaca benar (decorator bekerja)', async () => {
    const [mandiri, tunai] = await accountsNow();
    const categories = await firstValueFrom(observeCategories());
    const food = categories.find((c) => c.name === 'Makanan')!;
    const salary = categories.find((c) => c.name === 'Gaji')!;
    const at = new Date(2026, 11, 12, 12, 40).getTime();

    await createTransaction({ type: 'income', amount: 8_500_000, accountId: mandiri.id, categoryId: salary.id, occurredAt: new Date(2026, 10, 25, 8).getTime() });
    const id = await createTransaction({ type: 'expense', amount: 28_000, accountId: tunai.id, categoryId: food.id, note: '  Warteg Bahari  ', occurredAt: at });
    await createTransaction({ type: 'transfer', amount: 500_000, accountId: mandiri.id, toAccountId: tunai.id, categoryId: food.id, occurredAt: at });

    const txs = await txsNow();
    const warteg = txs.find((t) => t.id === id)!;
    expect(warteg).toMatchObject({ type: 'expense', amount: 28_000, note: 'Warteg Bahari', occurredAt: at, source: 'manual' });

    const transfer = txs.find((t) => t.type === 'transfer')!;
    expect(transfer.categoryId).toBeNull(); // kategori dibuang untuk transfer

    const balances = computeBalances(await accountsNow(), txs);
    expect(balances.get(mandiri.id)).toBe(8_000_000);
    expect(balances.get(tunai.id)).toBe(472_000);
  });

  it('query rentang periode: awal inklusif, akhir eksklusif', async () => {
    const inPeriod = await firstValueFrom(observeTransactionsBetween(new Date(2026, 10, 25), new Date(2026, 11, 25)));
    expect(inPeriod).toHaveLength(3);
    const before = await firstValueFrom(observeTransactionsBetween(new Date(2026, 9, 25), new Date(2026, 10, 25)));
    expect(before).toHaveLength(0);
    expect(inPeriod[0].occurredAt).toBeGreaterThanOrEqual(inPeriod[inPeriod.length - 1].occurredAt); // terbaru di atas
  });

  it('cocokkan saldo menyesuaikan saldo awal tanpa mengubah transaksi', async () => {
    const [mandiri] = await accountsNow();
    const before = computeBalances(await accountsNow(), await txsNow()).get(mandiri.id)!;
    await reconcileAccountBalance(mandiri.id, 10_188_000, before);
    const after = computeBalances(await accountsNow(), await txsNow()).get(mandiri.id);
    expect(after).toBe(10_188_000);
    expect(await txsNow()).toHaveLength(3);
  });

  it('hapus transaksi', async () => {
    const [first] = await txsNow();
    await deleteTransaction(first.id);
    expect(await txsNow()).toHaveLength(2);
  });
});

describe('validasi', () => {
  it.each([
    [{ type: 'expense' as const, amount: 0 }, 'Nominal'],
    [{ type: 'expense' as const, amount: 10.5 }, 'Nominal'],
    [{ type: 'expense' as const, amount: 1000, categoryId: null }, 'kategori'],
    [{ type: 'transfer' as const, amount: 1000, toAccountId: null }, 'tujuan'],
  ])('menolak input tidak valid %#', async (patch, message) => {
    const [mandiri] = await accountsNow();
    const categories = await firstValueFrom(observeCategories());
    const input = { accountId: mandiri.id, categoryId: categories[0].id, occurredAt: Date.now(), ...patch };
    await expect(createTransaction(input)).rejects.toThrow(ValidationError);
    await expect(createTransaction(input)).rejects.toThrow(new RegExp(message, 'i'));
  });

  it('menolak transfer ke akun yang sama', async () => {
    const [mandiri] = await accountsNow();
    await expect(
      createTransaction({ type: 'transfer', amount: 1000, accountId: mandiri.id, toAccountId: mandiri.id, occurredAt: Date.now() }),
    ).rejects.toThrow('tidak boleh sama');
  });
});

describe('anggaran', () => {
  it('setBudget membuat lalu memperbarui (bukan duplikat)', async () => {
    await setBudget(null, 6_000_000);
    await setBudget(null, 5_500_000);
    const budgets = await firstValueFrom(observeBudgets());
    expect(budgets).toEqual([expect.objectContaining({ categoryId: null, amount: 5_500_000 })]);
  });
});
