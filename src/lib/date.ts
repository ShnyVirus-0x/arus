/**
 * Utilitas tanggal berbasis kalender lokal perangkat.
 * Format Indonesia dibuat manual agar hasilnya konsisten di semua versi iOS/Hermes
 * dan tidak bergantung pada ketersediaan data locale Intl.
 */

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'] as const;
export const MONTHS_LONG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
] as const;
export const DAYS_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;
export const DAYS_LONG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;

const MS_PER_DAY = 86_400_000;

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, date.getHours(), date.getMinutes());
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/**
 * Selisih hari kalender (b − a). Dihitung lewat UTC agar tidak terpengaruh
 * perubahan zona waktu/DST di perangkat.
 */
export function diffCalendarDays(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / MS_PER_DAY);
}

/** Kunci stabil per hari, mis. "2026-12-12". */
export function dayKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

/** "12 Des" */
export function formatShortDate(date: Date): string {
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
}

/** "Sabtu, 12 Desember" */
export function formatLongDate(date: Date): string {
  return `${DAYS_LONG[date.getDay()]}, ${date.getDate()} ${MONTHS_LONG[date.getMonth()]}`;
}

/** "12:40" */
export function formatTime(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** Judul grup di Riwayat: "Hari ini · Sab, 12 Des", "Kemarin · Jum, 11 Des", "Kam, 10 Des". */
export function formatDayTitle(date: Date, now: Date): string {
  const base = `${DAYS_SHORT[date.getDay()]}, ${formatShortDate(date)}`;
  const diff = diffCalendarDays(date, now);
  if (diff === 0) return `Hari ini · ${base}`;
  if (diff === 1) return `Kemarin · ${base}`;
  return date.getFullYear() === now.getFullYear() ? base : `${base} ${date.getFullYear()}`;
}

/** Rentang inklusif: "25 Nov – 24 Des", atau dengan tahun bila berbeda tahun. */
export function formatDateRange(start: Date, endInclusive: Date): string {
  if (start.getFullYear() !== endInclusive.getFullYear()) {
    return `${formatShortDate(start)} ${start.getFullYear()} – ${formatShortDate(endInclusive)} ${endInclusive.getFullYear()}`;
  }
  return `${formatShortDate(start)} – ${formatShortDate(endInclusive)}`;
}

export function greeting(date: Date): string {
  const h = date.getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
}
