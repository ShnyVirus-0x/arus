import type { WeekendRule } from '@/domain/types';
import { addDays, daysInMonth, diffCalendarDays, formatDateRange, MONTHS_LONG, startOfDay } from '@/lib/date';

/**
 * Periode anggaran berbasis tanggal gajian.
 *
 * Contoh gajian tanggal 25: periode berjalan 25 Nov 00:00 sampai sebelum 25 Des 00:00.
 * Periode TIDAK disimpan di database; selalu dihitung ulang dari tanggal hari ini,
 * jadi otomatis berganti setiap tanggal gajian tanpa job atau cron.
 */
export interface PayPeriod {
  /** Awal periode (inklusif), jam 00:00. */
  start: Date;
  /** Akhir periode (eksklusif): tanggal gajian berikutnya jam 00:00. */
  end: Date;
  /** Hari terakhir periode (untuk tampilan). */
  lastDay: Date;
  totalDays: number;
  /** Hari ke-berapa hari ini dalam periode (mulai dari 1). */
  dayNumber: number;
  /** Sisa hari, TERMASUK hari ini. */
  daysLeft: number;
  /** "25 Nov – 24 Des", atau "Juni 2026" bila periodenya tepat satu bulan kalender. */
  label: string;
  /** true bila periode = 1 bulan kalender penuh (awal periode tanggal 1). */
  isCalendarMonth: boolean;
}

/** Tanggal gajian untuk bulan ke-`monthSerial` (tahun × 12 + bulan). */
function paydayOf(monthSerial: number, payday: number, rule: WeekendRule): Date {
  const year = Math.floor(monthSerial / 12);
  const month = monthSerial - year * 12;
  // Gajian tgl 29–31 di bulan pendek → hari terakhir bulan itu.
  const date = new Date(year, month, Math.min(payday, daysInMonth(year, month)));

  if (rule === 'previous-workday') {
    while (date.getDay() === 0 || date.getDay() === 6) {
      date.setDate(date.getDate() - 1);
    }
  }
  return date;
}

export function assertValidPayday(payday: number): void {
  if (!Number.isInteger(payday) || payday < 1 || payday > 31) {
    throw new RangeError(`Tanggal gajian harus 1–31, diterima: ${payday}`);
  }
}

export function getPayPeriod(now: Date, payday: number, rule: WeekendRule = 'none'): PayPeriod {
  assertValidPayday(payday);
  const today = startOfDay(now);
  const current = today.getFullYear() * 12 + today.getMonth();

  // Gajian bulan ini bisa belum tiba (periode mulai bulan lalu), atau, dengan aturan
  // akhir pekan, gajian bulan depan bisa maju ke bulan ini. Cek tiga kandidat.
  let startSerial = current - 1;
  for (const serial of [current, current + 1]) {
    if (paydayOf(serial, payday, rule).getTime() <= today.getTime()) startSerial = serial;
  }

  const start = paydayOf(startSerial, payday, rule);
  const end = paydayOf(startSerial + 1, payday, rule);
  const lastDay = addDays(end, -1);
  const totalDays = diffCalendarDays(start, end);
  const dayNumber = diffCalendarDays(start, today) + 1;

  return {
    start,
    end,
    lastDay,
    totalDays,
    dayNumber,
    daysLeft: totalDays - dayNumber + 1,
    label: isCalendarMonth(start, end) ? `${MONTHS_LONG[start.getMonth()]} ${start.getFullYear()}` : formatDateRange(start, lastDay),
    isCalendarMonth: isCalendarMonth(start, end),
  };
}

function isCalendarMonth(start: Date, end: Date): boolean {
  return start.getDate() === 1 && end.getDate() === 1 && diffCalendarDays(start, end) === daysInMonth(start.getFullYear(), start.getMonth());
}

/** Keterangan jenis periode untuk subjudul: "Bulan kalender" / "Periode gajian". */
export function periodKindLabel(period: PayPeriod): string {
  return period.isCalendarMonth ? 'Bulan kalender' : 'Periode gajian';
}

/** Periode sebelumnya, untuk perbandingan di laporan. */
export function getPreviousPayPeriod(period: PayPeriod, payday: number, rule: WeekendRule = 'none'): PayPeriod {
  return getPayPeriod(addDays(period.start, -1), payday, rule);
}

export function getNextPayPeriod(period: PayPeriod, payday: number, rule: WeekendRule = 'none'): PayPeriod {
  return getPayPeriod(period.end, payday, rule);
}

export function isInPeriod(timestamp: number, period: PayPeriod): boolean {
  return timestamp >= period.start.getTime() && timestamp < period.end.getTime();
}
