import type { Account, Transaction } from '@/domain/types';
import { computeBalances, computeCashflow, spentByCategory, totalBalance } from './balance';

const account = (id: string, initialBalance = 0): Account => ({
  id, name: id, kind: 'bank', initialBalance, color: '#000', isHiddenOnHome: false, sortOrder: 0, isArchived: false,
});

const tx = (p: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36), type: 'expense', amount: 0, accountId: 'mandiri',
  toAccountId: null, categoryId: 'food', note: '', occurredAt: 0, source: 'manual', externalRef: null, receiptFile: null, ...p,
});

describe('computeBalances', () => {
  const accounts = [account('mandiri', 2_000_000), account('dana'), account('tunai', 100_000)];
  const txs = [
    tx({ type: 'income', amount: 8_500_000, accountId: 'mandiri', categoryId: 'salary' }),
    tx({ type: 'expense', amount: 74_300, accountId: 'mandiri' }),
    tx({ type: 'transfer', amount: 500_000, accountId: 'mandiri', toAccountId: 'dana', categoryId: null }),
    tx({ type: 'expense', amount: 28_000, accountId: 'tunai' }),
  ];

  it('menerapkan pemasukan, pengeluaran, dan transfer', () => {
    const b = computeBalances(accounts, txs);
    expect(b.get('mandiri')).toBe(2_000_000 + 8_500_000 - 74_300 - 500_000);
    expect(b.get('dana')).toBe(500_000);
    expect(b.get('tunai')).toBe(72_000);
  });

  it('transfer tidak mengubah total saldo', () => {
    const withoutTransfer = txs.filter((t) => t.type !== 'transfer');
    expect(totalBalance(computeBalances(accounts, txs))).toBe(totalBalance(computeBalances(accounts, withoutTransfer)));
  });

  it('mengabaikan transaksi milik akun yang tidak dikenal (mis. diarsipkan)', () => {
    const b = computeBalances(accounts, [tx({ accountId: 'hilang', amount: 1_000 })]);
    expect(totalBalance(b)).toBe(2_100_000);
  });
});

describe('computeCashflow & spentByCategory', () => {
  const txs = [
    tx({ type: 'income', amount: 8_500_000 }),
    tx({ type: 'expense', amount: 100_000, categoryId: 'food' }),
    tx({ type: 'expense', amount: 50_000, categoryId: 'food' }),
    tx({ type: 'expense', amount: 20_000, categoryId: 'transport' }),
    tx({ type: 'transfer', amount: 999_999, categoryId: null }),
  ];

  it('transfer tidak dihitung sebagai arus kas', () => {
    expect(computeCashflow(txs)).toEqual({ income: 8_500_000, expense: 170_000, net: 8_330_000 });
  });

  it('menjumlahkan pengeluaran per kategori', () => {
    const s = spentByCategory(txs);
    expect(s.get('food')).toBe(150_000);
    expect(s.get('transport')).toBe(20_000);
  });
});
