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
 *  - satu transaksi yang tersebar di beberapa baris (tanggal / jam / keterangan / nominal di
 *    baris berbeda, seperti e-Statement Mandiri dwibahasa): dibaca per BLOK, dari baris
 *    bertanggal sampai sebelum baris bertanggal berikutnya
 *  - nomor urut di depan tanggal ("1  01 Apr 2026 ...")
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
/** Nomor urut kolom "No" di depan tanggal, hanya bila diikuti tanggal yang jelas (bulan teks atau ber-garis miring). */
const SEQ_BEFORE_DATE = /^\s*\d{1,4}\s+(?=\d{1,2}(?:\s+[A-Za-z]{3}|[/.-]\d{1,2}[/.-]))/;
/** Baris kop/kaki halaman & judul kolom: menutup blok transaksi dan tidak ikut dibaca. */
const NOT_TRANSACTION =
  /^\s*(SALDO\b|OPENING|CLOSING|TOTAL\b|JUMLAH\b|HALAMAN\b|PAGE\b|NAMA\b|NAME\b|PERIODE\b|PERIOD\b|NO\.?\s*REK|NOMOR\s*REK|ACCOUNT\b|REKENING\b|TANGGAL\b|DATE\b|KETERANGAN\b|REMARKS?\b|NO\b\s+TANGGAL|PT\.?\s*BANK\b|MENARA\b|PLAZA\b|JALAN\b|JL\.?\s|KAV\.?\b|MATA\s*UANG|CURRENCY\b|CABANG\b|BRANCH\b|ALAMAT\b|ADDRESS\b)|\b\d+\s+(DARI|OF)\s+\d+\s*$/i;
/** Jam "10:21:33 WIB" tidak termasuk keterangan. */
const TIME_TOKEN = /\b\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(WIB|WITA|WIT)?\b/gi;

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

function parseLeadingDate(rawLine: string, now: Date): { date: Date; rest: string } | null {
  const line = rawLine.replace(SEQ_BEFORE_DATE, '');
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

interface Block {
  date: Date;
  parts: string[];
}

export function parseMutationText(text: string, now: Date = new Date()): MutationRow[] {
  const rows: (Omit<MutationRow, 'ref' | 'direction' | 'uncertain'> & { marker: Direction | null })[] = [];

  // 1) Kelompokkan baris menjadi blok transaksi.
  const blocks: Block[] = [];
  let current: Block | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/[;\t]/g, '  ').replace(/"/g, '').trimEnd();
    if (!line.trim()) continue;
    const dated = parseLeadingDate(line, now);
    if (dated) {
      current = { date: dated.date, parts: [dated.rest] };
      blocks.push(current);
    } else if (NOT_TRANSACTION.test(line)) {
      current = null; // kop/kaki halaman: jangan sampai angka di sana terbaca sebagai nominal
    } else if (current) {
      current.parts.push(line);
    }
  }

  // 2) Baca tiap blok: nominal, saldo, arah, keterangan.
  for (const block of blocks) {
    const joined = block.parts.map((p) => p.trim()).join('  ');
    const money = findMoney(joined);
    if (money.length === 0) continue; // mis. "01/12 SALDO AWAL" tanpa nominal

    // e-Statement baru memberi tanda +/− pada nominal; bila ada, itulah nominal transaksinya.
    const signed = money.find((m) => /[-+]/.test(joined[m.index]));
    const first = signed ?? money[0];
    const last = money[money.length - 1];
    const balance = money.length >= 2 && last !== first ? last.value : null;

    const description = joined
      .split('')
      .map((ch, i) => (money.some((m) => i >= m.index && i < m.end) ? ' ' : ch))
      .join('')
      .replace(TIME_TOKEN, ' ')
      // Nomor referensi / rekening (token dengan ≥6 digit) dan tanda "-" kosong tidak perlu di catatan.
      .replace(/\S*\d\S*/g, (tok) => ((tok.match(/\d/g)?.length ?? 0) >= 6 ? ' ' : tok))
      .replace(/(^|\s)-(?=\s|$)/g, ' ')
      .replace(/\b(DB|CR|DEBET|KREDIT|DEBIT|CREDIT)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
    if (/^SALDO\s*(AWAL|AKHIR)/i.test(description)) continue;

    const after = joined.slice(first.end, first.end + 8);
    const before = joined.slice(Math.max(0, first.index - 6), first.index);
    let marker: Direction | null = null;
    if (first.negative || /^\s*(DB|D|DEBET|DEBIT)\b/i.test(after) || /\b(DB|DEBET)\s*$/i.test(before)) marker = 'out';
    else if (joined[first.index] === '+' || /^\s*(CR|K|KREDIT|CREDIT)\b/i.test(after) || /\b(CR|KREDIT)\s*$/i.test(before)) marker = 'in';
    else if (/\bDB\b/i.test(joined)) marker = 'out';
    else if (/\bCR\b/i.test(joined)) marker = 'in';

    rows.push({ date: block.date, description: description || 'Transaksi', amount: first.value, balance, marker });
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
