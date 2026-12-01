import type { Transaction, WeekendRule } from '@/domain/types';
import { getPayPeriod } from '@/features/budget/period';
import { addDays, dayKey } from '@/lib/date';

/**
 * Pengingat gajian: muncul di Beranda sejak tanggal gajian sampai gaji itu dicatat.
 * Tanggal gajian TERPISAH dari awal periode anggaran (mis. periode per bulan kalender,
 * gaji masuk tanggal 25). Nominal & akun diisi dari gaji terakhir supaya cukup satu ketukan.
 */
export interface SalaryReminder {
  categoryId: string;
  /** Tanggal gajian terakhir yang sudah lewat (atau hari ini). */
  salaryDate: Date;
  /** Nominal gaji terakhir; null bila belum pernah mencatat gaji. */
  amount: number | null;
  /** Akun penerima gaji terakhir; null bila belum pernah. */
  accountId: string | null;
  /** Waktu yang dipakai saat mencatat: tanggal gajian jam 08:00 (tidak melewati sekarang). */
  occurredAt: number;
  /** Kunci untuk menyembunyikan pengingat khusus gajian ini. */
  periodKey: string;
}

export const SALARY_HOUR = 8;
/** Gaji yang cair sedikit lebih awal (mis. sebelum libur) tetap dianggap gaji bulan ini. */
const EARLY_DAYS = 7;

/** Tanggal gajian terakhir ≤ hari ini (aturan akhir pekan ikut diterapkan). */
export function lastSalaryDate(now: Date, salaryDay: number, rule: WeekendRule): Date {
  return getPayPeriod(now, salaryDay, rule).start;
}

export function getSalaryReminder(
  transactions: readonly Transaction[],
  salaryCategoryId: string | null,
  salaryDay: number,
  rule: WeekendRule,
  now: Date,
  dismissedKey: string | null,
): SalaryReminder | null {
  if (!salaryCategoryId) return null;
  const salaryDate = lastSalaryDate(now, salaryDay, rule);
  const periodKey = dayKey(salaryDate);
  if (dismissedKey === periodKey) return null;

  const windowStart = addDays(salaryDate, -EARLY_DAYS).getTime();
  let last: Transaction | null = null;
  for (const t of transactions) {
    if (t.type !== 'income' || t.categoryId !== salaryCategoryId) continue;
    if (t.occurredAt >= windowStart) return null; // gaji bulan ini sudah dicatat
    if (!last || t.occurredAt > last.occurredAt) last = t;
  }

  const at = new Date(salaryDate);
  at.setHours(SALARY_HOUR, 0, 0, 0);
  return {
    categoryId: salaryCategoryId,
    salaryDate,
    amount: last?.amount ?? null,
    accountId: last?.accountId ?? null,
    occurredAt: Math.min(at.getTime(), now.getTime()),
    periodKey,
  };
}
