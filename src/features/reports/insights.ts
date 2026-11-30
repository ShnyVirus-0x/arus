import type { Transaction, WeekendRule } from '@/domain/types';
import { computeCashflow, spentByCategory, type Cashflow } from '@/features/accounts/balance';
import { getPreviousPayPeriod, isInPeriod, type PayPeriod } from '@/features/budget/period';

export interface PeriodSummary {
  period: PayPeriod;
  cashflow: Cashflow;
}

/** N periode gajian terakhir (lama → baru), termasuk periode berjalan. */
export function lastPeriods(current: PayPeriod, count: number, payday: number, rule: WeekendRule): PayPeriod[] {
  const list = [current];
  while (list.length < count) list.unshift(getPreviousPayPeriod(list[0], payday, rule));
  return list;
}

export function summarize(periods: PayPeriod[], txs: Transaction[]): PeriodSummary[] {
  return periods.map((period) => ({ period, cashflow: computeCashflow(txs.filter((t) => isInPeriod(t.occurredAt, period))) }));
}

export interface CategoryChange {
  categoryId: string;
  current: number;
  previous: number;
  /** null bila periode lalu nol. */
  changeRatio: number | null;
}

/**
 * Perubahan pengeluaran per kategori dibanding periode lalu, dinormalisasi ke hari yang sama
 * (periode berjalan baru hari ke-N, jadi dibandingkan dengan N hari pertama periode lalu).
 */
export function categoryChanges(txs: Transaction[], current: PayPeriod, previous: PayPeriod): CategoryChange[] {
  const cutoff = previous.start.getTime() + (current.dayNumber * 86_400_000);
  const cur = spentByCategory(txs.filter((t) => isInPeriod(t.occurredAt, current)));
  const prev = spentByCategory(txs.filter((t) => isInPeriod(t.occurredAt, previous) && t.occurredAt < cutoff));
  const ids = new Set([...cur.keys(), ...prev.keys()]);
  return [...ids]
    .map((categoryId) => {
      const c = cur.get(categoryId) ?? 0;
      const p = prev.get(categoryId) ?? 0;
      return { categoryId, current: c, previous: p, changeRatio: p > 0 ? (c - p) / p : null };
    })
    .sort((a, b) => b.current - b.previous - (a.current - a.previous));
}

/** Pengeluaran per hari rata-rata dan proyeksi akhir periode dengan laju saat ini. */
export function projection(expense: number, period: PayPeriod): { perDay: number; projected: number } {
  const perDay = period.dayNumber > 0 ? Math.round(expense / period.dayNumber) : 0;
  return { perDay, projected: perDay * period.totalDays };
}
