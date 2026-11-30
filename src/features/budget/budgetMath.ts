import type { Rupiah } from '@/domain/types';

export type BudgetStatus = 'safe' | 'warning' | 'critical' | 'over';

export interface BudgetProgress {
  limit: Rupiah;
  spent: Rupiah;
  remaining: Rupiah;
  /** 0..n (bisa > 1 bila melewati batas). */
  ratio: number;
  status: BudgetStatus;
}

/** Ambang yang sama dipakai untuk warna UI dan (nanti) notifikasi. */
export const WARNING_RATIO = 0.75;
export const CRITICAL_RATIO = 0.9;

export function budgetProgress(limit: Rupiah, spent: Rupiah): BudgetProgress {
  const ratio = limit > 0 ? spent / limit : 0;
  const status: BudgetStatus =
    ratio > 1 ? 'over' : ratio >= CRITICAL_RATIO ? 'critical' : ratio >= WARNING_RATIO ? 'warning' : 'safe';
  return { limit, spent, remaining: limit - spent, ratio, status };
}

/**
 * Batas aman belanja per hari: sisa anggaran dibagi sisa hari (termasuk hari ini),
 * dibulatkan KE BAWAH ke ratusan rupiah supaya tidak memberi rasa aman palsu.
 */
export function safeDailySpend(remaining: Rupiah, daysLeft: number): Rupiah {
  if (remaining <= 0 || daysLeft <= 0) return 0;
  return Math.floor(remaining / daysLeft / 100) * 100;
}
