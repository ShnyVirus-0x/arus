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

describe('fase 2: edit, impor, tagihan, target, arsip, cadangan', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const repo = require('./repositories') as typeof import('./repositories');

  const ids = async () => {
    const accounts = await accountsNow();
    const categories = await firstValueFrom(observeCategories());
    return {
      mandiri: accounts.find((a) => a.name === 'Mandiri')!,
      dana: accounts.find((a) => a.name === 'DANA')!,
      food: categories.find((c) => c.name === 'Makanan')!,
      bills: categories.find((c) => c.name === 'Tagihan')!,
    };
  };

  it('updateTransaction mengubah field tanpa mengubah sumber/ref', async () => {
    const { mandiri, food } = await ids();
    const id = await repo.createTransaction({ type: 'expense', amount: 10_000, accountId: mandiri.id, categoryId: food.id, occurredAt: 1, source: 'mutation', externalRef: 'mut:x#1' });
    await repo.updateTransaction(id, { type: 'expense', amount: 12_500, accountId: mandiri.id, categoryId: food.id, note: 'Koreksi', occurredAt: 2 });
    expect(await repo.getTransaction(id)).toMatchObject({ amount: 12_500, note: 'Koreksi', occurredAt: 2, source: 'mutation', externalRef: 'mut:x#1' });
    expect(await repo.getTransaction('tidak-ada')).toBeNull();
  });

  it('importTransactions: batch atomik, validasi gagal = tidak ada yang tersimpan', async () => {
    const { mandiri, food } = await ids();
    const before = (await txsNow()).length;
    const good = { type: 'expense' as const, amount: 5_000, accountId: mandiri.id, categoryId: food.id, occurredAt: 3, externalRef: 'mut:y#1' };
    await expect(repo.importTransactions([good, { ...good, amount: 0 }])).rejects.toThrow(ValidationError);
    expect(await txsNow()).toHaveLength(before);
    expect(await repo.importTransactions([good, { ...good, externalRef: 'mut:y#2' }])).toBe(2);
    expect((await txsNow()).filter((t) => t.source === 'mutation' && t.externalRef?.startsWith('mut:y'))).toHaveLength(2);
  });

  it('payBill mencatat pengeluaran + menandai lunas dalam satu batch', async () => {
    const { mandiri, bills } = await ids();
    const billId = await repo.saveBill(null, { name: 'Internet rumah', amount: 385_000, dueDay: 15, accountId: mandiri.id, categoryId: bills.id, isActive: true });
    await repo.payBill(billId, new Date(2026, 11, 14, 9));
    const [bill] = (await firstValueFrom(repo.observeBills())).filter((b) => b.id === billId);
    expect(bill.lastPaidMonth).toBe('2026-12');
    const paid = (await txsNow()).find((t) => t.externalRef === `bill:${billId}:2026-12`);
    expect(paid).toMatchObject({ amount: 385_000, type: 'expense', note: 'Internet rumah' });
    await expect(repo.saveBill(null, { name: 'X', amount: 1000, dueDay: 32, accountId: mandiri.id, categoryId: bills.id, isActive: true })).rejects.toThrow('1–31');
  });

  it('target: setor, tarik, dan tolak saldo negatif', async () => {
    const id = await repo.saveGoal(null, { name: 'Dana darurat', target: 18_000_000, deadline: null, color: '#0F7B53' });
    await repo.depositGoal(id, 7_500_000);
    await repo.depositGoal(id, -500_000);
    await expect(repo.depositGoal(id, -10_000_000)).rejects.toThrow('melebihi');
    expect((await firstValueFrom(repo.observeGoals())).find((g) => g.id === id)).toMatchObject({ saved: 7_000_000 });
  });

  it('arsip akun & kategori: tetap ada di lookup dengan flag isArchived', async () => {
    const id = await repo.createAccount({ name: 'Bank lama', kind: 'bank', color: '#000', isHiddenOnHome: false, initialBalance: 0 });
    await repo.setAccountArchived(id, true);
    expect((await accountsNow()).find((a) => a.id === id)?.isArchived).toBe(true);
    const cat = await repo.createCategory({ name: 'Kos', type: 'expense', icon: 'house.fill', color: '#000' });
    await repo.setCategoryArchived(cat, true);
    expect((await firstValueFrom(observeCategories())).find((c) => c.id === cat)?.isArchived).toBe(true);
  });

  it('cadangan → pulihkan menghasilkan data identik (id & relasi utuh)', async () => {
    const snapshot = await repo.exportAllData();
    expect(snapshot.transactions.length).toBeGreaterThan(0);
    const { mandiri, food } = await ids();
    await repo.createTransaction({ type: 'expense', amount: 99_999, accountId: mandiri.id, categoryId: food.id, occurredAt: 4 });
    await repo.restoreAllData(snapshot);
    const after = await repo.exportAllData();
    const byId = <T extends { id: string }>(xs: T[]) => [...xs].sort((a, b) => a.id.localeCompare(b.id));
    expect(byId(after.transactions)).toEqual(byId(snapshot.transactions));
    expect(byId(after.accounts)).toEqual(byId(snapshot.accounts));
    expect(byId(after.bills)).toEqual(byId(snapshot.bills));
    expect((await txsNow()).some((t) => t.amount === 99_999)).toBe(false);
  });
});
