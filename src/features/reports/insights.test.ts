import type { Transaction } from '@/domain/types';
import { getPayPeriod, getPreviousPayPeriod } from '@/features/budget/period';
import { categoryChanges, lastPeriods, projection, summarize } from './insights';

const tx = (amount: number, date: Date, categoryId = 'food', type: Transaction['type'] = 'expense'): Transaction => ({
  id: Math.random().toString(36), type, amount, accountId: 'm', toAccountId: null, categoryId, note: '',
  occurredAt: date.getTime(), source: 'manual', externalRef: null, receiptFile: null,
});

const current = getPayPeriod(new Date(2026, 11, 12), 25);
const previous = getPreviousPayPeriod(current, 25);

it('lastPeriods urut lama → baru', () => {
  const ps = lastPeriods(current, 3, 25, 'none');
  expect(ps.map((p) => p.label)).toEqual(['25 Sep – 24 Okt', '25 Okt – 24 Nov', '25 Nov – 24 Des']);
});

it('summarize per periode', () => {
  const s = summarize([previous, current], [tx(100, new Date(2026, 10, 1)), tx(50, new Date(2026, 11, 1)), tx(1000, new Date(2026, 10, 26), 'salary', 'income')]);
  expect(s.map((x) => x.cashflow.expense)).toEqual([100, 50]);
  expect(s[1].cashflow.income).toBe(1000);
});

it('categoryChanges dinormalisasi ke hari yang sama', () => {
  // Hari ini hari ke-18. Periode lalu: 100 di hari ke-3 (dihitung), 900 di hari ke-25 (tidak dihitung).
  const txs = [tx(100, new Date(2026, 9, 27)), tx(900, new Date(2026, 10, 18)), tx(150, new Date(2026, 10, 28))];
  const [food] = categoryChanges(txs, current, previous);
  expect(food).toMatchObject({ current: 150, previous: 100 });
  expect(food.changeRatio).toBeCloseTo(0.5);
});

it('projection', () => {
  expect(projection(1_800_000, current)).toEqual({ perDay: 100_000, projected: 3_000_000 });
});
