import type { Transaction, TransactionType } from '@/domain/types';
import { diffCalendarDays } from '@/lib/date';

/**
 * Pencocokan untuk mencegah transaksi tercatat dua kali.
 * - exact: externalRef sama (baris mutasi yang sama diimpor ulang) → dilewati otomatis.
 * - likely: nominal & jenis sama dalam ±1 hari (mis. sudah dicatat manual, atau struk
 *   dari belanja yang juga muncul di mutasi) → ditandai, pengguna yang memutuskan.
 */
export type MatchKind = 'exact' | 'likely' | 'none';

export interface MatchResult {
  kind: MatchKind;
  existing: Transaction | null;
}

export function findMatch(
  candidate: { externalRef: string | null; amount: number; type: TransactionType; occurredAt: number },
  existing: Transaction[],
  usedIds: Set<string> = new Set(),
): MatchResult {
  if (candidate.externalRef) {
    const exact = existing.find((t) => t.externalRef === candidate.externalRef);
    if (exact) return { kind: 'exact', existing: exact };
  }
  const date = new Date(candidate.occurredAt);
  const likely = existing.find(
    (t) =>
      !usedIds.has(t.id) &&
      t.amount === candidate.amount &&
      t.type === candidate.type &&
      Math.abs(diffCalendarDays(new Date(t.occurredAt), date)) <= 1,
  );
  return likely ? { kind: 'likely', existing: likely } : { kind: 'none', existing: null };
}
