import { MONTH_CODES } from './parseReceipt';

/**
 * Parser mutasi rekening dari TEKS (ditempel dari PDF/e-Statement, atau isi CSV).
 *
 * PENTING: format mutasi Mandiri yang pasti belum diverifikasi dengan file asli.
 * Parser ini sengaja toleran terhadap banyak format umum mutasi bank Indonesia:
 *  - baris diawali tanggal: "01/12/2026", "01/12", "01-12-26", "01 Des 2026"
 *  - nominal format Indonesia "500.000,00" atau Inggris "500,000.00"
 *  - arah dari penanda DB/CR, D/K, tanda minus, atau dari selisih kolom saldo
 *  - keterangan yang terpotong ke baris berikutnya digabung
 * Semua hasil selalu ditampilkan untuk diperiksa pengguna sebelum disimpan.
 */

export type Direction = 'in' | 'out';

export interface MutationRow {
  date: Date;
  description: string;
  amount: number;
  direction: Direction;
  /** Saldo setelah transaksi, bila tercantum. */
  balance: number | null;
  /** true bila arah ditebak (tidak ada penanda/saldo) → perlu dicek pengguna. */
  uncertain: boolean;
  /** Kunci stabil untuk mencegah impor ganda. */
  ref: string;
}

const MAX_AMOUNT = 100_000_000_000;

const DATE_AT_START = /^\s*(\d{1,2})[/.\- ](\d{1,2}|[A-Za-z]{3})[A-Za-z]*(?:[/.\- ](\d{4}|\d{2}))?(?=\s|$|[,;])/;

/** Nominal dengan pemisah ribuan dan/atau dua desimal. Angka polos tanpa pemisah (no. referensi) diabaikan. */
function parseMoneyToken(token: string): number | null {
  const t = token.replace(/^[-+]/, '');
  let integer: string;
  if (/^\d{1,3}(\.\d{3})+(,\d{2})?$/.test(t) || /^\d+,\d{2}$/.test(t)) {
    integer = t.split(',')[0].replace(/\./g, ''); // gaya Indonesia
  } else if (/^\d{1,3}(,\d{3})+(\.\d{2})?$/.test(t) || /^\d+\.\d{2}$/.test(t)) {
    integer = t.split('.')[0].replace(/,/g, ''); // gaya Inggris
  } else {
    return null;
  }
  const value = Number(integer);
  return Number.isSafeInteger(value) && value <= MAX_AMOUNT ? value : null;
}

interface MoneyHit {
  value: number;
  negative: boolean;
  index: number;
  end: number;
}

function findMoney(line: string): MoneyHit[] {
  const hits: MoneyHit[] = [];
  const re = /[-+]?[\d.,]*\d/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const value = parseMoneyToken(m[0]);
    if (value !== null && value > 0) hits.push({ value, negative: m[0].startsWith('-'), index: m.index, end: m.index + m[0].length });
  }
  return hits;
}

function parseLeadingDate(line: string, now: Date): { date: Date; rest: string } | null {
  const m = line.match(DATE_AT_START);
  if (!m) return null;
  const day = Number(m[1]);
  const monthToken = m[2].toUpperCase();
  const month = /^\d+$/.test(monthToken) ? Number(monthToken) - 1 : MONTH_CODES[monthToken.slice(0, 3)];
  if (month === undefined || month < 0 || month > 11) return null;

  let year: number;
  if (m[3]) {
    year = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
  } else {
    // Tanpa tahun: pakai tahun ini, kecuali bulannya di masa depan → tahun lalu.
    year = now.getFullYear() - (month > now.getMonth() ? 1 : 0);
  }
  const date = new Date(year, month, day, 12);
  if (date.getMonth() !== month || date.getDate() !== day) return null;
  return { date, rest: line.slice(m[0].length) };
}

const normalize = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

export function parseMutationText(text: string, now: Date = new Date()): MutationRow[] {
  const rows: (Omit<MutationRow, 'ref' | 'direction' | 'uncertain'> & { marker: Direction | null })[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/[;\t]/g, '  ').replace(/"/g, '').trimEnd();
    if (!line.trim()) continue;

    const dated = parseLeadingDate(line, now);
    if (!dated) {
      // Lanjutan keterangan dari baris sebelumnya (bukan baris header/total).
      const last = rows[rows.length - 1];
      if (last && findMoney(line).length === 0 && !/^\s*(SALDO\s*(AWAL|AKHIR)|TOTAL|HALAMAN|PAGE|TANGGAL)\b/i.test(line)) {
        last.description = `${last.description} ${line.trim()}`.trim();
      }
      continue;
    }

    const money = findMoney(dated.rest);
    if (money.length === 0) continue; // mis. "01/12 SALDO AWAL" tanpa nominal

    const first = money[0];
    const balance = money.length >= 2 ? money[money.length - 1].value : null;
    const description = dated.rest.slice(0, first.index).replace(/\s+/g, ' ').trim();
    if (/^SALDO\s*(AWAL|AKHIR)/i.test(description)) continue;

    const after = dated.rest.slice(first.end, first.end + 8);
    const before = dated.rest.slice(Math.max(0, first.index - 6), first.index);
    let marker: Direction | null = null;
    if (first.negative || /^\s*(DB|D|DEBET|DEBIT)\b/i.test(after) || /\b(DB|DEBET)\s*$/i.test(before)) marker = 'out';
    else if (/^\s*(CR|K|KREDIT|CREDIT)\b/i.test(after) || /\b(CR|KREDIT)\s*$/i.test(before)) marker = 'in';
    else if (/\bDB\b/i.test(dated.rest)) marker = 'out';
    else if (/\bCR\b/i.test(dated.rest)) marker = 'in';

    rows.push({ date: dated.date, description: description || 'Transaksi', amount: first.value, balance, marker });
  }

  // Arah dari selisih saldo bila penanda tidak ada; lalu buat ref unik per hari.
  const seen = new Map<string, number>();
  return rows.map((r, i) => {
    let direction: Direction = r.marker ?? 'out';
    let uncertain = r.marker === null;
    const prev = rows[i - 1];
    if (r.marker === null && r.balance !== null && prev?.balance != null) {
      const diff = r.balance - prev.balance;
      if (Math.abs(diff) === r.amount) {
        direction = diff > 0 ? 'in' : 'out';
        uncertain = false;
      }
    }
    const base = `mut:${r.date.getFullYear()}-${r.date.getMonth() + 1}-${r.date.getDate()}:${direction}:${r.amount}:${normalize(r.description).slice(0, 32)}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { date: r.date, description: r.description, amount: r.amount, balance: r.balance, direction, uncertain, ref: `${base}#${n}` };
  });
}
