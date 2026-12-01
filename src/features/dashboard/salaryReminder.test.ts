import type { Transaction } from '@/domain/types';

import { getSalaryReminder } from './salaryReminder';

const NOW = new Date(2026, 11, 1, 9, 0); // 1 Des 2026 → gajian terakhir 25 Nov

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
    ...p,
  }) as Transaction;

describe('pengingat gajian', () => {
  it('muncul bila gaji bulan ini belum dicatat, terisi dari gaji terakhir', () => {
    const r = getSalaryReminder(
      [tx({ amount: 8_000_000, occurredAt: new Date(2026, 8, 25, 8).getTime() }), tx({ amount: 8_500_000 })],
      'gaji',
      25,
      'none',
      NOW,
      null,
    );
    expect(r).toMatchObject({ amount: 8_500_000, accountId: 'kuning', occurredAt: new Date(2026, 10, 25, 8).getTime(), periodKey: '2026-11-25' });
    expect(r?.salaryDate).toEqual(new Date(2026, 10, 25));
  });

  it('tidak bergantung pada awal periode: periode per bulan kalender, gaji tetap tanggal 25', () => {
    // Pada 1 Des periode kalender baru mulai, tapi gaji 25 Nov belum dicatat → tetap diingatkan.
    expect(getSalaryReminder([tx({})], 'gaji', 25, 'none', NOW, null)?.salaryDate).toEqual(new Date(2026, 10, 25));
    // Sebelum tanggal 25 Des, gaji 25 Nov yang sudah tercatat cukup.
    expect(getSalaryReminder([tx({ occurredAt: new Date(2026, 10, 25, 9).getTime() })], 'gaji', 25, 'none', new Date(2026, 11, 20), null)).toBeNull();
    // Mulai 25 Des muncul lagi untuk gaji Desember.
    expect(getSalaryReminder([tx({ occurredAt: new Date(2026, 10, 25, 9).getTime() })], 'gaji', 25, 'none', new Date(2026, 11, 25, 10), null)?.salaryDate).toEqual(new Date(2026, 11, 25));
  });

  it('gaji yang cair beberapa hari lebih awal tetap dihitung', () => {
    expect(getSalaryReminder([tx({ occurredAt: new Date(2026, 10, 22, 9).getTime() })], 'gaji', 25, 'none', NOW, null)).toBeNull();
  });

  it('pemasukan lain (bukan kategori gaji) tidak dihitung', () => {
    expect(getSalaryReminder([tx({ categoryId: 'bonus', occurredAt: new Date(2026, 10, 26).getTime() })], 'gaji', 25, 'none', NOW, null)).not.toBeNull();
  });

  it('belum pernah mencatat gaji: tetap muncul tanpa nominal', () => {
    expect(getSalaryReminder([], 'gaji', 25, 'none', NOW, null)).toMatchObject({ amount: null, accountId: null });
  });

  it('bisa disembunyikan khusus gajian ini; gajian berikutnya muncul lagi', () => {
    expect(getSalaryReminder([], 'gaji', 25, 'none', NOW, '2026-11-25')).toBeNull();
    expect(getSalaryReminder([], 'gaji', 25, 'none', new Date(2026, 11, 26), '2026-11-25')).not.toBeNull();
  });

  it('tanpa kategori gaji tidak muncul', () => {
    expect(getSalaryReminder([], null, 25, 'none', NOW, null)).toBeNull();
  });

  it('di hari gajian sebelum jam 08:00 waktu tidak melewati sekarang', () => {
    const early = new Date(2026, 10, 25, 6, 30);
    expect(getSalaryReminder([], 'gaji', 25, 'none', early, null)?.occurredAt).toBe(early.getTime());
  });
});
