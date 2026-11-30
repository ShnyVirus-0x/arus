import type { Account, Category, Transaction } from '@/domain/types';
import { DEFAULT_SETTINGS } from '@/domain/types';
import { BackupError, createBackup, parseBackup } from './backup';
import { csvCell, transactionsToCsv } from './csv';

const account: Account = { id: 'a1', name: 'Mandiri', kind: 'bank', initialBalance: 1000, color: '#000', isHiddenOnHome: false, sortOrder: 0, isArchived: false };
const category: Category = { id: 'c1', name: 'Makanan', type: 'expense', icon: 'fork.knife', color: '#000', sortOrder: 0, isArchived: false };
const tx: Transaction = {
  id: 't1', type: 'expense', amount: 28_000, accountId: 'a1', toAccountId: null, categoryId: 'c1',
  note: 'Warteg, "enak"', occurredAt: new Date(2026, 11, 12, 12, 40).getTime(), source: 'manual', externalRef: null, receiptFile: null,
};
const data = { accounts: [account], categories: [category], transactions: [tx], budgets: [], bills: [], goals: [], settings: DEFAULT_SETTINGS };

describe('backup', () => {
  it('round-trip', () => {
    const file = createBackup(data, new Date('2026-12-12T00:00:00Z'));
    expect(parseBackup(JSON.stringify(file))).toEqual(file);
  });

  it('menolak file asing, versi lebih baru, dan relasi rusak', () => {
    expect(() => parseBackup('bukan json')).toThrow(BackupError);
    expect(() => parseBackup(JSON.stringify({ format: 'lain' }))).toThrow('bukan file cadangan');
    expect(() => parseBackup(JSON.stringify({ ...createBackup(data), version: 99 }))).toThrow('lebih baru');
    const broken = createBackup({ ...data, transactions: [{ ...tx, accountId: 'tidak-ada' }] });
    expect(() => parseBackup(JSON.stringify(broken))).toThrow('akun tidak dikenal');
    const float = createBackup({ ...data, transactions: [{ ...tx, amount: 10.5 }] });
    expect(() => parseBackup(JSON.stringify(float))).toThrow('nominal');
  });
});

describe('csv', () => {
  it('escape tanda kutip, koma, dan mencegah formula injection', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell(28000)).toBe('28000');
  });

  it('baris transaksi lengkap dengan BOM', () => {
    const csv = transactionsToCsv([tx], { accounts: new Map([['a1', account]]), categories: new Map([['c1', category]]) });
    expect(csv.startsWith('﻿Tanggal,Jam,Jenis')).toBe(true);
    expect(csv).toContain('2026-12-12,12:40,Pengeluaran,28000,Mandiri,,Makanan,"Warteg, ""enak""",manual');
  });
});
