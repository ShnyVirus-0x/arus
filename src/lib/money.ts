import type { Rupiah } from '@/domain/types';

/** Batas aman nominal satu transaksi: Rp 100 miliar. */
export const MAX_AMOUNT: Rupiah = 100_000_000_000;

const MINUS = '−'; // tanda minus tipografis (−), lebih rapi dari "-"

export function isValidAmount(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0 && value <= MAX_AMOUNT;
}

/** 1250000 → "1.250.000" */
export function groupThousands(value: number): string {
  return Math.abs(Math.trunc(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export type SignMode = 'auto' | 'always' | 'never';

/**
 * Format rupiah konsisten untuk seluruh aplikasi.
 * - auto:   minus hanya untuk angka negatif  → "Rp 1.000", "−Rp 1.000"
 * - always: plus/minus selalu tampil          → "+Rp 1.000"
 * - never:  tanpa tanda                       → "Rp 1.000"
 */
export function formatRupiah(value: Rupiah, sign: SignMode = 'auto'): string {
  const body = `Rp ${groupThousands(value)}`;
  if (sign === 'never' || value === 0) return body;
  if (value < 0) return `${MINUS}${body}`;
  return sign === 'always' ? `+${body}` : body;
}

/** Format ringkas untuk ruang sempit: 4215300 → "Rp 4,2 jt". */
export function formatRupiahCompact(value: Rupiah): string {
  const abs = Math.abs(value);
  const prefix = value < 0 ? MINUS : '';
  const fmt = (n: number, unit: string) =>
    `${prefix}Rp ${n.toFixed(1).replace(/\.0$/, '').replace('.', ',')} ${unit}`;
  if (abs >= 1_000_000_000) return fmt(abs / 1_000_000_000, 'M');
  if (abs >= 1_000_000) return fmt(abs / 1_000_000, 'jt');
  if (abs >= 10_000) return fmt(abs / 1_000, 'rb');
  return formatRupiah(value);
}
