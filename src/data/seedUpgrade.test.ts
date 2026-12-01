/**
 * Upgrade seed v1 → v2 untuk pengguna lama, dan penyimpanan atomik transfer ke rekening lain.
 * File terpisah: `ensureSeeded` menyimpan status di modul, jadi butuh registri modul sendiri.
 */
import { firstValueFrom } from 'rxjs';

import { db, setDatabase } from '@/db';
import { migrate } from '@/db/schema';
import { createTestDatabaseFor } from '@/db/testDb';
import { computeBalances } from '@/features/accounts/balance';
import { buildExternalTransfer } from '@/features/transactions/externalTransfer';

import { createTransactions, kvSet, observeAccounts, observeAllTransactions, observeCategories } from './repositories';
import { ensureSeeded } from './seed';
import { getSettings, loadSettings, updateSettings } from './settings';

beforeAll(async () => {
  const database = await createTestDatabaseFor();
  await migrate(database);
  setDatabase(database);
  // Simulasi pengguna lama (seed v1): sudah punya kategori sendiri, salah satunya bernama sama
  // dengan kategori baru dan sengaja diarsipkan.
  const t = Date.now();
  await db().run(`INSERT INTO accounts (id, name, kind, initial_balance, color, created_at, updated_at) VALUES ('mandiri', 'Mandiri', 'bank', 1000000, '#000', ?, ?)`, [t, t]);
  await db().run(`INSERT INTO categories (id, name, type, icon, color, sort_order, created_at, updated_at) VALUES ('food', 'Makanan', 'expense', 'fork.knife', '#000', 0, ?, ?)`, [t, t]);
  await db().run(
    `INSERT INTO categories (id, name, type, icon, color, sort_order, archived_at, created_at, updated_at) VALUES ('fee-old', 'biaya admin', 'expense', 'tag.fill', '#000', 5, ?, ?, ?)`,
    [t, t, t],
  );
  await kvSet('seed_version', 1);
  await ensureSeeded();
});

describe('upgrade seed v1 → v2', () => {
  it('hanya menambah kategori baru yang belum ada; akun & kategori lama tidak disentuh', async () => {
    const categories = await firstValueFrom(observeCategories());
    expect(categories.map((c) => c.name).sort()).toEqual(['Makanan', 'Transfer Keluar', 'biaya admin']);
    expect(categories.find((c) => c.id === 'fee-old')?.isArchived).toBe(true); // tidak dihidupkan lagi
    expect(categories.find((c) => c.name === 'Transfer Keluar')?.sortOrder).toBe(6);
    expect((await firstValueFrom(observeAccounts())).map((a) => a.name)).toEqual(['Mandiri']);
    const v = await db().first<{ value: string }>(`SELECT value FROM kv WHERE key = 'seed_version'`);
    expect(JSON.parse(v!.value)).toBe(2);
  });
});

describe('transfer ke rekening lain', () => {
  it('nominal + admin tersimpan atomik dan mengurangi saldo', async () => {
    const list = buildExternalTransfer({
      accountId: 'mandiri',
      amount: 200_000,
      fee: 2_500,
      categoryId: 'food',
      feeCategoryId: 'fee-old',
      recipient: { bank: 'BCA', name: 'Budi' },
      occurredAt: Date.now(),
    });
    await createTransactions(list);
    const txs = await firstValueFrom(observeAllTransactions());
    expect(txs.map((t) => [t.type, t.amount, t.source])).toEqual([
      ['expense', 2_500, 'manual'],
      ['expense', 200_000, 'manual'],
    ]);
    const balances = computeBalances(await firstValueFrom(observeAccounts()), txs);
    expect(balances.get('mandiri')).toBe(797_500);
  });

  it('bila satu gagal validasi, tidak ada yang tersimpan', async () => {
    const before = (await firstValueFrom(observeAllTransactions())).length;
    await expect(
      createTransactions([
        { type: 'expense', amount: 10_000, accountId: 'mandiri', categoryId: 'food', occurredAt: 1 },
        { type: 'expense', amount: 0, accountId: 'mandiri', categoryId: 'food', occurredAt: 2 },
      ]),
    ).rejects.toThrow('Nominal');
    expect(await firstValueFrom(observeAllTransactions())).toHaveLength(before);
  });
});

describe('pengaturan: awal periode & tanggal gajian terpisah', () => {
  it('data lama tanpa salaryDay memakai tanggal gajian lama; keduanya bisa diatur terpisah', async () => {
    await kvSet('settings', { payday: 25, weekendRule: 'none' });
    await loadSettings();
    expect(getSettings()).toMatchObject({ payday: 25, salaryDay: 25 });
    await updateSettings({ payday: 1 });
    await loadSettings();
    expect(getSettings()).toMatchObject({ payday: 1, salaryDay: 25 });
    await expect(updateSettings({ salaryDay: 40 })).rejects.toThrow();
  });
});
