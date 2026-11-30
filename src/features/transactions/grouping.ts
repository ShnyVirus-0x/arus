import type { Account, Category, Rupiah, Transaction } from '@/domain/types';
import { dayKey, formatDayTitle } from '@/lib/date';

export type QuickFilter =
  | { kind: 'all' }
  | { kind: 'type'; type: 'expense' | 'income' }
  | { kind: 'account'; accountId: string }
  | { kind: 'accountKind'; accountKind: Account['kind'] };

export interface TransactionLookup {
  accounts: Map<string, Account>;
  categories: Map<string, Category>;
}

function matchesFilter(tx: Transaction, filter: QuickFilter, lookup: TransactionLookup): boolean {
  switch (filter.kind) {
    case 'all':
      return true;
    case 'type':
      return tx.type === filter.type;
    case 'account':
      return tx.accountId === filter.accountId || tx.toAccountId === filter.accountId;
    case 'accountKind': {
      const kinds = [tx.accountId, tx.toAccountId].map((id) => (id ? lookup.accounts.get(id)?.kind : undefined));
      return kinds.includes(filter.accountKind);
    }
  }
}

/** Pencarian bebas: catatan, kategori, akun, atau nominal ("28000" maupun "28.000"). */
function matchesQuery(tx: Transaction, query: string, lookup: TransactionLookup): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const digits = q.replace(/[.,\s]/g, '');
  if (/^\d+$/.test(digits) && String(tx.amount).includes(digits)) return true;

  const haystack = [
    tx.note,
    tx.categoryId ? lookup.categories.get(tx.categoryId)?.name : '',
    lookup.accounts.get(tx.accountId)?.name,
    tx.toAccountId ? lookup.accounts.get(tx.toAccountId)?.name : '',
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}

export function filterTransactions(
  txs: Transaction[],
  filter: QuickFilter,
  query: string,
  lookup: TransactionLookup,
): Transaction[] {
  return txs.filter((tx) => matchesFilter(tx, filter, lookup) && matchesQuery(tx, query, lookup));
}

export interface DaySection {
  key: string;
  title: string;
  /** Pemasukan − pengeluaran hari itu (transfer diabaikan). */
  net: Rupiah;
  data: Transaction[];
}

/** Kelompokkan per hari, terbaru di atas. */
export function groupByDay(txs: Transaction[], now: Date): DaySection[] {
  const sorted = [...txs].sort((a, b) => b.occurredAt - a.occurredAt);
  const sections: DaySection[] = [];
  const byKey = new Map<string, DaySection>();

  for (const tx of sorted) {
    const date = new Date(tx.occurredAt);
    const key = dayKey(date);
    let section = byKey.get(key);
    if (!section) {
      section = { key, title: formatDayTitle(date, now), net: 0, data: [] };
      byKey.set(key, section);
      sections.push(section);
    }
    section.data.push(tx);
    if (tx.type === 'income') section.net += tx.amount;
    else if (tx.type === 'expense') section.net -= tx.amount;
  }
  return sections;
}
