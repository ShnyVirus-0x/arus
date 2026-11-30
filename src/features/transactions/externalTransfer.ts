import type { NewTransactionInput } from '@/data/repositories';

/**
 * Transfer ke rekening orang lain (bukan akun milik sendiri).
 *
 * Secara akuntansi uangnya KELUAR dari kantong Anda, jadi dicatat sebagai PENGELUARAN
 * (bukan transfer internal) agar saldo, budget, dan laporan tetap benar. Biaya admin
 * dicatat sebagai pengeluaran terpisah supaya terlihat berapa total biaya admin per periode.
 */

/** Nilai khusus di pilihan "Ke akun" untuk rekening milik orang lain. */
export const EXTERNAL_TARGET = '__external';

/** Tujuan yang paling sering dipakai, untuk isian cepat. Tetap bisa diketik bebas. */
export const COMMON_DESTINATIONS = ['BCA', 'BRI', 'BNI', 'Mandiri', 'BSI', 'SeaBank', 'Jago', 'DANA', 'OVO', 'GoPay', 'ShopeePay'] as const;

/** Biaya admin umum: gratis (sesama bank), Rp 1.000 (top up e-wallet), Rp 2.500 (BI-FAST), Rp 6.500 (online). */
export const FEE_PRESETS = [0, 1_000, 2_500, 6_500] as const;

export const MAX_FEE = 100_000;
const MAX_RECENT = 6;

export interface Recipient {
  bank: string;
  name: string;
}

const clean = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max);

export function sanitizeRecipient(r: Recipient): Recipient {
  return { bank: clean(r.bank, 40), name: clean(r.name, 60) };
}

/** "Transfer ke BCA · Budi" lalu catatan pengguna bila ada. */
export function transferNote(recipient: Recipient, extra = ''): string {
  const r = sanitizeRecipient(recipient);
  const head = `Transfer ke ${r.bank}${r.name ? ` · ${r.name}` : ''}`;
  const tail = clean(extra, 500);
  return (tail ? `${head} · ${tail}` : head).slice(0, 500);
}

export interface ExternalTransferInput {
  accountId: string;
  amount: number;
  fee: number;
  categoryId: string;
  feeCategoryId: string;
  recipient: Recipient;
  note?: string;
  occurredAt: number;
}

/** Menghasilkan 1 atau 2 transaksi (nominal + biaya admin) yang harus disimpan atomik. */
export function buildExternalTransfer(input: ExternalTransferInput): NewTransactionInput[] {
  const r = sanitizeRecipient(input.recipient);
  if (!r.bank) throw new Error('Isi bank atau e-wallet tujuan.');
  if (!Number.isInteger(input.fee) || input.fee < 0 || input.fee > MAX_FEE) throw new Error('Biaya admin tidak valid.');

  const base = { type: 'expense' as const, accountId: input.accountId, occurredAt: input.occurredAt };
  const list: NewTransactionInput[] = [{ ...base, amount: input.amount, categoryId: input.categoryId, note: transferNote(r, input.note) }];
  if (input.fee > 0) {
    // +1 ms: urutan di daftar tetap "transfer, lalu biaya admin".
    list.push({ ...base, amount: input.fee, categoryId: input.feeCategoryId, note: `Biaya admin transfer ke ${r.bank}`, occurredAt: input.occurredAt + 1 });
  }
  return list;
}

/** Daftar penerima terakhir: terbaru di depan, tanpa duplikat (tidak peka huruf besar/kecil). */
export function rememberRecipient(list: readonly Recipient[], recipient: Recipient, max = MAX_RECENT): Recipient[] {
  const r = sanitizeRecipient(recipient);
  if (!r.bank) return [...list];
  const key = (x: Recipient) => `${x.bank}|${x.name}`.toLowerCase();
  return [r, ...list.filter((x) => key(x) !== key(r))].slice(0, max);
}

/** Validasi data penerima dari penyimpanan (bisa rusak/lama). */
export function parseRecipients(value: unknown): Recipient[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x): x is Recipient => !!x && typeof x === 'object' && typeof x.bank === 'string' && typeof x.name === 'string')
    .map(sanitizeRecipient)
    .filter((x) => x.bank)
    .slice(0, MAX_RECENT);
}
