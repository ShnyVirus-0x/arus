import type { Transaction } from '@/domain/types';

/**
 * "Belajar" dari koreksi pengguna, tanpa server dan tanpa model AI:
 * setiap transaksi hasil impor mutasi (beserta perubahan yang dibuat pengguna sesudahnya)
 * menjadi contoh. Keterangan diringkas menjadi kunci pedagang, mis.
 *   "Pembayaran QR ke GRAB TRANSPORT 6066..."  → "GRAB TRANSPORT"
 *   "Transfer ke BANK MANDIRI NAMA ORANG 1120…" → "BANK MANDIRI NAMA ORANG"
 * Impor berikutnya dengan kunci & arah yang sama memakai pilihan TERAKHIR pengguna.
 * Semua dihitung dari data lokal; tidak ada yang dikirim ke mana pun.
 */

export type Learned = { kind: 'category'; categoryId: string } | { kind: 'transfer'; otherAccountId: string };
export type Direction = 'in' | 'out';

const PREFIXES = [
  'PEMBAYARAN QR KE',
  'PEMBAYARAN QR',
  'PEMBAYARAN',
  'TRANSAKSI DI EDC',
  'TRANSAKSI EDC',
  'TRANSFER BI FAST',
  'TRANSFER BIFAST',
  'TRANSFER ANTAR MANDIRI',
  'TRANSFER KE',
  'TRANSFER DARI',
  'TRANSFER',
  'TRSF E BANKING DB',
  'TRSF E BANKING CR',
  'KE',
  'DARI',
];

export function learnKey(description: string): string {
  const words = description
    .toUpperCase()
    .replace(/[^A-Z0-9& ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !/\d/.test(w));
  if (words[0] === 'BIAYA') return words.slice(0, 3).join(' ');
  let text = words.join(' ');
  for (let changed = true; changed; ) {
    changed = false;
    for (const p of PREFIXES) {
      if (text === p || text.startsWith(`${p} `)) {
        text = text.slice(p.length).trim();
        changed = true;
      }
    }
  }
  return text.split(' ').filter(Boolean).slice(0, 4).join(' ');
}

export const memoryKey = (direction: Direction, description: string) => {
  const k = learnKey(description);
  return k ? `${direction}|${k}` : '';
};

/**
 * Ingatan dari riwayat. Kategori berlaku untuk semua akun; transfer hanya bila melibatkan
 * `accountId` (rekening yang sedang diimpor).
 */
export function buildMemory(transactions: readonly Transaction[], accountId: string): Map<string, Learned> {
  const memory = new Map<string, { learned: Learned; at: number }>();
  const put = (direction: Direction, note: string, learned: Learned, at: number) => {
    const key = memoryKey(direction, note);
    if (!key) return;
    const prev = memory.get(key);
    if (!prev || at >= prev.at) memory.set(key, { learned, at });
  };
  for (const t of transactions) {
    if (t.source !== 'mutation' || !t.note) continue;
    const at = t.occurredAt; // contoh paling baru (berdasarkan tanggal transaksi) yang menang
    if (t.type === 'income' && t.categoryId) put('in', t.note, { kind: 'category', categoryId: t.categoryId }, at);
    else if (t.type === 'expense' && t.categoryId) put('out', t.note, { kind: 'category', categoryId: t.categoryId }, at);
    else if (t.type === 'transfer' && t.toAccountId) {
      if (t.accountId === accountId) put('out', t.note, { kind: 'transfer', otherAccountId: t.toAccountId }, at);
      else if (t.toAccountId === accountId) put('in', t.note, { kind: 'transfer', otherAccountId: t.accountId }, at);
    }
  }
  return new Map([...memory].map(([k, v]) => [k, v.learned]));
}
