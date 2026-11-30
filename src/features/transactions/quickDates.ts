import type { WeekendRule } from '@/domain/types';
import { getPayPeriod } from '@/features/budget/period';
import { addDays, diffCalendarDays, startOfDay } from '@/lib/date';

/**
 * Logika pemilih tanggal cepat di form transaksi (fungsi murni, mudah diuji).
 */

/** Ganti tanggalnya saja, jam & menit dipertahankan. */
export function withDay(base: Date, day: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), base.getHours(), base.getMinutes());
}

export function isSameDay(a: Date, b: Date): boolean {
  return diffCalendarDays(a, b) === 0;
}

/**
 * Kisi kalender satu bulan, minggu dimulai Senin. `null` = sel kosong di luar bulan.
 * Selalu kelipatan 7 sel.
 */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // Senin = 0
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array<null>(lead).fill(null)];
  for (let d = 1; d <= days; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7) cells.push(null);
  const weeks: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export interface PeriodInfo {
  /** 0 = periode berjalan, -1 = periode lalu, -2 = dua periode lalu, 1 = periode depan. */
  offset: number;
  /** "25 Okt – 24 Nov" */
  range: string;
  /** "Periode berjalan", "Periode lalu", "2 periode lalu", "Periode depan" */
  name: string;
}

/** Tanggal `date` masuk periode gajian yang mana, relatif terhadap `now`. */
export function periodOf(date: Date, now: Date, payday: number, rule: WeekendRule): PeriodInfo {
  const target = getPayPeriod(date, payday, rule);
  const current = getPayPeriod(now, payday, rule);
  let offset = 0;
  if (target.start.getTime() < current.start.getTime()) {
    // Mundur periode demi periode (aman terhadap aturan akhir pekan yang menggeser tanggal gajian).
    let p = current;
    while (p.start.getTime() > target.start.getTime() && offset > -240) {
      p = getPayPeriod(addDays(p.start, -1), payday, rule);
      offset--;
    }
  } else if (target.start.getTime() > current.start.getTime()) {
    offset = 1;
  }
  const name = offset === 0 ? 'Periode berjalan' : offset === -1 ? 'Periode lalu' : offset > 0 ? 'Periode depan' : `${-offset} periode lalu`;
  return { offset, range: target.label, name };
}

/** Tanggal paling akhir yang boleh dipilih (hari ini; transaksi masa depan tidak masuk akal). */
export function isSelectableDay(day: Date, now: Date): boolean {
  return startOfDay(day).getTime() <= startOfDay(now).getTime();
}

// ---------------------------------------------------------------------------
// "Tanggal terakhir dipakai": memudahkan mencatat banyak transaksi bulan lalu
// berturut-turut. Hanya di memori (hilang saat aplikasi ditutup) dan kedaluwarsa
// 30 menit, supaya tidak mengejutkan di sesi berikutnya.
// ---------------------------------------------------------------------------
const STICKY_TTL_MS = 30 * 60_000;
let sticky: { day: Date; at: number } | null = null;

export function rememberBackdate(day: Date, now: Date = new Date()): void {
  sticky = isSameDay(day, now) ? null : { day: startOfDay(day), at: now.getTime() };
}

export function recentBackdate(now: Date = new Date()): Date | null {
  if (!sticky || now.getTime() - sticky.at > STICKY_TTL_MS) return null;
  return isSameDay(sticky.day, now) || isSameDay(sticky.day, addDays(now, -1)) ? null : sticky.day;
}
