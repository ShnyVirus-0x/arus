import type { Bill, Goal } from '@/domain/types';
import { billReminders, billState, describeDue, sortedBillStates, unpaidTotal } from './bills';
import { goalProgress } from './goals';

const bill = (p: Partial<Bill>): Bill => ({
  id: 'b', name: 'Internet rumah', amount: 385_000, dueDay: 15, accountId: 'm', categoryId: 'c',
  isActive: true, lastPaidMonth: null, ...p,
});
const now = new Date(2026, 11, 12, 10);

describe('billState', () => {
  it('3 hari lagi = soon', () => {
    const s = billState(bill({}), now);
    expect(s.status).toBe('soon');
    expect(s.daysUntil).toBe(3);
    expect(describeDue(s)).toBe('3 hari lagi');
  });
  it('terlambat', () => {
    expect(billState(bill({ dueDay: 10 }), now)).toMatchObject({ status: 'overdue', daysUntil: -2 });
  });
  it('lunas bulan ini → jatuh tempo berikutnya bulan depan', () => {
    const s = billState(bill({ dueDay: 11, lastPaidMonth: '2026-12' }), now);
    expect(s.status).toBe('paid');
    expect(s.dueDate).toEqual(new Date(2027, 0, 11));
  });
  it('tgl 31 di Februari → 28 Feb', () => {
    expect(billState(bill({ dueDay: 31 }), new Date(2027, 1, 1)).dueDate).toEqual(new Date(2027, 1, 28));
  });
});

describe('sortedBillStates & unpaidTotal', () => {
  const bills = [
    bill({ id: '1', dueDay: 25, amount: 750_000 }),
    bill({ id: '2', dueDay: 11, amount: 186_000, lastPaidMonth: '2026-12' }),
    bill({ id: '3', dueDay: 10, amount: 100_000 }),
    bill({ id: '4', dueDay: 20, isActive: false }),
  ];
  it('urut mendesak dan abaikan nonaktif', () => {
    const s = sortedBillStates(bills, now);
    expect(s.map((x) => x.bill.id)).toEqual(['3', '1', '2']);
    expect(unpaidTotal(s)).toBe(850_000);
  });
});

describe('billReminders', () => {
  it('H-3 dan hari-H jam 9, hanya masa depan, lewati bulan lunas', () => {
    const r = billReminders([bill({ id: 'net' })], now, String);
    // 12 Des: H-3 (12 Des 09:00) sudah lewat jam 10 → hanya hari-H 15 Des + 2 jadwal Januari.
    expect(r.map((x) => x.id)).toEqual(['bill:net:2026-12:h0', 'bill:net:2027-01:h3', 'bill:net:2027-01:h0']);
    expect(r[0].date).toEqual(new Date(2026, 11, 15, 9));

    const paid = billReminders([bill({ id: 'net', lastPaidMonth: '2026-12' })], now, String);
    expect(paid.every((x) => x.id.includes('2027-01'))).toBe(true);
  });
});

describe('goalProgress', () => {
  const goal = (p: Partial<Goal>): Goal => ({ id: 'g', name: 'Dana darurat', target: 18_000_000, saved: 7_500_000, deadline: null, color: '#000', ...p });
  it('setoran per bulan dibulatkan ke atas ke ribuan', () => {
    const g = goalProgress(goal({ deadline: new Date(2027, 5, 1).getTime() }), now);
    expect(g.monthsLeft).toBe(7); // Des..Jun
    expect(g.perMonth).toBe(1_500_000);
    expect(g.ratio).toBeCloseTo(0.4167, 3);
  });
  it('tanpa tenggat / sudah tercapai', () => {
    expect(goalProgress(goal({}), now).perMonth).toBeNull();
    expect(goalProgress(goal({ saved: 20_000_000, deadline: now.getTime() }), now)).toMatchObject({ done: true, perMonth: 0, ratio: 1 });
  });
});
