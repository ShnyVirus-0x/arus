import type { Account, Category, Transaction } from '@/domain/types';
import { filterTransactions, groupByDay, type TransactionLookup } from './grouping';

const accounts: Account[] = [
  { id: 'mandiri', name: 'Mandiri', kind: 'bank', initialBalance: 0, color: '#000', isHiddenOnHome: false, sortOrder: 0, isArchived: false },
  { id: 'dana', name: 'DANA', kind: 'ewallet', initialBalance: 0, color: '#000', isHiddenOnHome: false, sortOrder: 1, isArchived: false },
];
const categories: Category[] = [
  { id: 'food', name: 'Makanan', type: 'expense', icon: 'fork.knife', color: '#000', sortOrder: 0, isArchived: false },
];
const lookup: TransactionLookup = {
  accounts: new Map(accounts.map((a) => [a.id, a])),
  categories: new Map(categories.map((c) => [c.id, c])),
};

const tx = (p: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36), type: 'expense', amount: 10_000, accountId: 'mandiri',
  toAccountId: null, categoryId: 'food', note: '', occurredAt: 0, source: 'manual', externalRef: null, receiptFile: null, ...p,
});

const now = new Date(2026, 11, 12, 15);
const txs = [
  tx({ note: 'Warteg Bahari', amount: 28_000, occurredAt: new Date(2026, 11, 12, 12, 40).getTime() }),
  tx({ type: 'income', amount: 8_500_000, categoryId: 'salary', occurredAt: new Date(2026, 10, 25, 8).getTime() }),
  tx({ type: 'transfer', amount: 500_000, toAccountId: 'dana', categoryId: null, occurredAt: new Date(2026, 11, 11, 9).getTime() }),
  tx({ amount: 74_300, occurredAt: new Date(2026, 11, 11, 19).getTime() }),
];

describe('groupByDay', () => {
  it('urut terbaru, judul relatif, dan total bersih tanpa transfer', () => {
    const s = groupByDay(txs, now);
    expect(s.map((x) => x.title)).toEqual(['Hari ini · Sab, 12 Des', 'Kemarin · Jum, 11 Des', 'Rab, 25 Nov']);
    expect(s[1].net).toBe(-74_300);
    expect(s[1].data[0].amount).toBe(74_300); // 19:00 di atas 09:00
  });
});

describe('filterTransactions', () => {
  it('filter jenis', () => {
    expect(filterTransactions(txs, { kind: 'type', type: 'income' }, '', lookup)).toHaveLength(1);
  });
  it('filter jenis akun mencakup transfer ke e-wallet', () => {
    expect(filterTransactions(txs, { kind: 'accountKind', accountKind: 'ewallet' }, '', lookup)).toHaveLength(1);
  });
  it('cari catatan, kategori, dan nominal bertitik', () => {
    expect(filterTransactions(txs, { kind: 'all' }, 'warteg', lookup)).toHaveLength(1);
    expect(filterTransactions(txs, { kind: 'all' }, 'makanan', lookup)).toHaveLength(2);
    expect(filterTransactions(txs, { kind: 'all' }, '74.300', lookup)).toHaveLength(1);
  });
});
