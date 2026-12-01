import type { Transaction } from '@/domain/types';
import type { PayPeriod } from '@/features/budget/period';
import { dayKey } from '@/lib/date';

/**
 * Pengingat gajian: muncul di Beranda selama gaji periode berjalan belum dicatat.
 * Nominal & akun diisi dari gaji terakhir supaya cukup satu ketukan.
 */
export interface SalaryReminder {
  categoryId: string;
  /** Nominal gaji terakhir; null bila belum pernah mencatat gaji. */
  amount: number | null;
  /** Akun penerima gaji terakhir; null bila belum pernah. */
  accountId: string | null;
  /** Waktu yang dipakai saat mencatat: tanggal gajian jam 08:00 (tidak melewati sekarang). */
  occurredAt: number;
  /** Kunci periode, dipakai untuk menyembunyikan pengingat khusus periode ini. */
  periodKey: string;
}

export const SALARY_HOUR = 8;

export function periodKeyOf(period: PayPeriod): string {
  return dayKey(period.start);
}

export function getSalaryReminder(
  transactions: readonly Transaction[],
  salaryCategoryId: string | null,
  period: PayPeriod,
  now: Date,
  dismissedPeriodKey: string | null,
): SalaryReminder | null {
  if (!salaryCategoryId) return null;
  const periodKey = periodKeyOf(period);
  if (dismissedPeriodKey === periodKey) return null;

  const start = period.start.getTime();
  const end = period.end.getTime();
  let last: Transaction | null = null;
  for (const t of transactions) {
    if (t.type !== 'income' || t.categoryId !== salaryCategoryId) continue;
    if (t.occurredAt >= start && t.occurredAt < end) return null; // sudah dicatat periode ini
    if (t.occurredAt < start && (!last || t.occurredAt > last.occurredAt)) last = t;
  }

  const payday = new Date(period.start);
  payday.setHours(SALARY_HOUR, 0, 0, 0);
  return {
    categoryId: salaryCategoryId,
    amount: last?.amount ?? null,
    accountId: last?.accountId ?? null,
    occurredAt: Math.min(payday.getTime(), now.getTime()),
    periodKey,
  };
}
