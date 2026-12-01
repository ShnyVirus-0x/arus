import type { Transaction } from '@/domain/types';
import { getPayPeriod } from '@/features/budget/period';

import { getSalaryReminder } from './salaryReminder';

const NOW = new Date(2026, 11, 1, 9, 0); // 1 Des 2026 → periode 25 Nov – 24 Des
const PERIOD = getPayPeriod(NOW, 25, 'none');

const tx = (p: Partial<Transaction>): Transaction =>
  ({
    id: Math.random().toString(36),
    type: 'income',
    amount: 8_500_000,
    accountId: 'kuning',
    toAccountId: null,
    categoryId: 'gaji',
    note: '',
    occurredAt: new Date(2026, 9, 25, 8).getTime(),
    source: 'manual',
    externalRef: null,
    receiptFile: null,
    createdAt: 0,
    updatedAt: 0,
    ...p,
  }) as Transaction;

describe('pengingat gajian', () => {
  it('muncul bila gaji periode ini belum dicatat, terisi dari gaji terakhir', () => {
    const r = getSalaryReminder(
      [tx({ amount: 8_000_000, occurredAt: new Date(2026, 8, 25, 8).getTime() }), tx({ amount: 8_500_000, accountId: 'kuning' })],
      'gaji',
      PERIOD,
      NOW,
      null,
    );
    expect(r).toEqual({ categoryId: 'gaji', amount: 8_500_000, accountId: 'kuning', occurredAt: new Date(2026, 10, 25, 8).getTime(), periodKey: '2026-11-25' });
  });

  it('hilang setelah gaji periode ini dicatat', () => {
    expect(getSalaryReminder([tx({}), tx({ occurredAt: new Date(2026, 10, 25, 10).getTime() })], 'gaji', PERIOD, NOW, null)).toBeNull();
  });

  it('pemasukan lain (bukan kategori gaji) tidak dihitung', () => {
    expect(getSalaryReminder([tx({ categoryId: 'bonus', occurredAt: new Date(2026, 10, 26).getTime() })], 'gaji', PERIOD, NOW, null)).not.toBeNull();
  });

  it('belum pernah mencatat gaji: tetap muncul tanpa nominal', () => {
    expect(getSalaryReminder([], 'gaji', PERIOD, NOW, null)).toMatchObject({ amount: null, accountId: null });
  });

  it('bisa disembunyikan khusus periode ini; periode berikutnya muncul lagi', () => {
    expect(getSalaryReminder([], 'gaji', PERIOD, NOW, '2026-11-25')).toBeNull();
    const next = getPayPeriod(new Date(2026, 11, 26), 25, 'none');
    expect(getSalaryReminder([], 'gaji', next, new Date(2026, 11, 26), '2026-11-25')).not.toBeNull();
  });

  it('tanpa kategori gaji tidak muncul', () => {
    expect(getSalaryReminder([], null, PERIOD, NOW, null)).toBeNull();
  });

  it('di hari gajian sebelum jam 08:00 waktu tidak melewati sekarang', () => {
    const early = new Date(2026, 10, 25, 6, 30);
    const r = getSalaryReminder([], 'gaji', getPayPeriod(early, 25, 'none'), early, null);
    expect(r?.occurredAt).toBe(early.getTime());
  });
});
