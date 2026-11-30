import type { Transaction } from '@/domain/types';
import type { TransactionLookup } from '@/features/transactions/grouping';
import { dayKey, formatTime } from '@/lib/date';

const TYPE_LABEL: Record<Transaction['type'], string> = { expense: 'Pengeluaran', income: 'Pemasukan', transfer: 'Transfer' };

/**
 * Satu sel CSV (RFC 4180) yang aman.
 * Sel yang diawali = + - @ diberi apostrof agar tidak dieksekusi sebagai rumus
 * oleh Excel/Numbers (CSV injection).
 */
export function csvCell(value: string | number): string {
  if (typeof value === 'number') return String(value);
  let s = value;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV untuk Excel/Numbers. Diawali BOM agar huruf non-ASCII terbaca benar di Excel. */
export function transactionsToCsv(txs: Transaction[], lookup: TransactionLookup): string {
  const header = ['Tanggal', 'Jam', 'Jenis', 'Nominal', 'Akun', 'Akun tujuan', 'Kategori', 'Catatan', 'Sumber'];
  const rows = [...txs]
    .sort((a, b) => a.occurredAt - b.occurredAt)
    .map((t) => {
      const d = new Date(t.occurredAt);
      return [
        dayKey(d),
        formatTime(d),
        TYPE_LABEL[t.type],
        t.amount,
        lookup.accounts.get(t.accountId)?.name ?? '',
        t.toAccountId ? (lookup.accounts.get(t.toAccountId)?.name ?? '') : '',
        t.categoryId ? (lookup.categories.get(t.categoryId)?.name ?? '') : '',
        t.note,
        t.source,
      ]
        .map(csvCell)
        .join(',');
    });
  return `﻿${[header.join(','), ...rows].join('\r\n')}\r\n`;
}
