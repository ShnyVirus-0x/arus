/**
 * Parser struk belanja Indonesia dari hasil OCR (baris teks).
 * Fungsi murni tanpa dependensi native, sehingga bisa diuji penuh dengan Jest.
 */

export interface ReceiptItem {
  name: string;
  amount: number;
}

export type Confidence = 'high' | 'medium' | 'low';

export type PaymentHint = 'cash' | 'debit' | 'credit' | 'qris' | 'dana' | 'ovo' | 'gopay' | 'shopeepay' | null;

export interface ParsedReceipt {
  merchant: string | null;
  total: number | null;
  date: Date | null;
  items: ReceiptItem[];
  payment: PaymentHint;
  confidence: Confidence;
  rawText: string;
}

const MIN_AMOUNT = 100;
const MAX_AMOUNT = 100_000_000;
const MAX_ITEMS = 50;

/** "28.000", "1.250.000", "28.000,00", "28000" */
const AMOUNT_TOKEN = /\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d+(?:[.,]\d{2})?/g;

const TOTAL_KEYWORDS: readonly (readonly [RegExp, number])[] = [
  [/\bGRAND\s*TOTAL\b/, 100],
  [/\bTOTAL\s*(BELANJA|BAYAR|HARGA|TAGIHAN|PEMBAYARAN)\b/, 90],
  [/\bHARUS\s*DIBAYAR\b/, 90],
  [/\bTOTAL\b/, 70],
  [/\bJUMLAH\b/, 50],
];

const NOT_TOTAL = /\b(SUB\s*-?\s*TOTAL|TOTAL\s*(ITEM|QTY|DISKON|HEMAT|POTONGAN)|KEMBALI(AN)?|TUNAI|CASH|PPN|DPP|PAJAK|DISKON|POIN)\b/;
const CASH_LINE = /\b(TUNAI|CASH)\b/;
const CHANGE_LINE = /\bKEMBALI(AN)?\b/;
const HEADER_NOISE = /\b(JL\.?|JALAN|TELP|TLP|PHONE|HP|NPWP|WWW|HTTP|KASIR|NO\.?\s*TRX|STRUK|RUKO|KEC\.?|KAB\.?|KOTA)\b/;

const NUMERIC_DATE = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/;
const ISO_DATE = /\b(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})\b/;
const TEXT_DATE = /\b(\d{1,2})[\s-]([A-Z]{3})[A-Z]*[\s-](\d{4}|\d{2})\b/;
const TIME = /\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/;

export const MONTH_CODES: Record<string, number> = {
  JAN: 0, FEB: 1, MAR: 2, APR: 3, MEI: 4, MAY: 4, JUN: 5, JUL: 6,
  AGU: 7, AGT: 7, AUG: 7, SEP: 8, OKT: 9, OCT: 9, NOV: 10, DES: 11, DEC: 11,
};

const PAYMENT_PATTERNS: readonly (readonly [RegExp, Exclude<PaymentHint, null>])[] = [
  [/\bSHOPEE\s*PAY\b/, 'shopeepay'],
  [/\bGO\s*PAY\b/, 'gopay'],
  [/\bOVO\b/, 'ovo'],
  [/\bDANA\b/, 'dana'],
  [/\bQRIS\b/, 'qris'],
  [/\bDEBIT\b/, 'debit'],
  [/\b(KREDIT|CREDIT)\b/, 'credit'],
  [/\b(TUNAI|CASH)\b/, 'cash'],
];

/** Dua digit terakhir setelah pemisah dianggap desimal (sen), lalu dibuang. */
export function toRupiah(token: string): number | null {
  const digits = token.replace(/[.,]\d{2}$/, '').replace(/\D/g, '');
  if (!digits) return null;
  const value = Number(digits);
  return value >= MIN_AMOUNT && value <= MAX_AMOUNT ? value : null;
}

function lastAmount(line: string): number | null {
  const tokens = line.match(AMOUNT_TOKEN);
  if (!tokens) return null;
  for (let i = tokens.length - 1; i >= 0; i--) {
    const v = toRupiah(tokens[i]);
    if (v !== null) return v;
  }
  return null;
}

const isAmountOnly = (line: string) => /^\s*(RP\.?)?\s*[\d.,]+\s*$/i.test(line);
const hasDateOrTime = (u: string) => NUMERIC_DATE.test(u) || ISO_DATE.test(u) || TEXT_DATE.test(u) || TIME.test(u);

function findTotal(lines: string[], upper: string[]): { value: number; score: number; index: number } | null {
  let best: { value: number; score: number; index: number } | null = null;
  upper.forEach((u, i) => {
    if (NOT_TOTAL.test(u)) return;
    const keyword = TOTAL_KEYWORDS.find(([re]) => re.test(u));
    if (!keyword) return;
    const next = lines[i + 1];
    const value = lastAmount(lines[i]) ?? (next && isAmountOnly(next) ? lastAmount(next) : null);
    if (value === null) return;
    const score = keyword[1];
    if (!best || score > best.score || (score === best.score && value > best.value)) best = { value, score, index: i };
  });
  return best;
}

function findCashMinusChange(lines: string[], upper: string[]): number | null {
  const cashIdx = upper.findIndex((u) => CASH_LINE.test(u) && !CHANGE_LINE.test(u));
  const changeIdx = upper.findIndex((u) => CHANGE_LINE.test(u));
  if (cashIdx < 0 || changeIdx < 0) return null;
  const cash = lastAmount(lines[cashIdx]);
  const changeLine = lines[changeIdx];
  const change = lastAmount(changeLine) ?? (/\b0+\s*$/.test(changeLine) ? 0 : null);
  if (cash === null || change === null) return null;
  const total = cash - change;
  return total >= MIN_AMOUNT ? total : null;
}

function cleanItemName(line: string): string {
  const name = line
    .replace(/(RP\.?\s*)?[\d.,]+\s*$/i, '')
    .replace(/\b\d+\s*[xX@]\s*[\d.,]*\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return (name.match(/[A-Za-z]/g)?.length ?? 0) >= 2 ? name : '';
}

function findItems(lines: string[], upper: string[], endIndex: number): ReceiptItem[] {
  const items: ReceiptItem[] = [];
  for (let i = 0; i < endIndex && items.length < MAX_ITEMS; i++) {
    const u = upper[i];
    if (NOT_TOTAL.test(u) || HEADER_NOISE.test(u) || hasDateOrTime(u)) continue;
    if (TOTAL_KEYWORDS.some(([re]) => re.test(u))) continue;
    const amount = lastAmount(lines[i]);
    if (amount === null) continue;
    let name = cleanItemName(lines[i]);
    // Format minimarket: nama barang satu baris, "qty x harga  subtotal" di baris berikutnya.
    if (!name && i > 0 && lastAmount(lines[i - 1]) === null) name = cleanItemName(lines[i - 1]);
    if (name) items.push({ name, amount });
  }
  return items;
}

function toTitleCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/(^|\s)(\S)/g, (_, sp: string, c: string) => sp + c.toUpperCase());
}

function findMerchant(lines: string[], upper: string[]): string | null {
  for (let i = 0; i < Math.min(4, lines.length); i++) {
    const u = upper[i];
    if ((u.match(/[A-Z]/g)?.length ?? 0) < 3 || HEADER_NOISE.test(u) || hasDateOrTime(u)) continue;
    if (lastAmount(lines[i]) !== null) continue;
    return toTitleCase(lines[i]);
  }
  return null;
}

export function buildDate(d: number, m: number, y: number, time: RegExpMatchArray | null, now: Date): Date | null {
  const year = y < 100 ? 2000 + y : y;
  const date = new Date(year, m, d, time ? Number(time[1]) : 12, time ? Number(time[2]) : 0);
  if (date.getFullYear() !== year || date.getMonth() !== m || date.getDate() !== d) return null;
  const oneDay = 86_400_000;
  if (date.getTime() > now.getTime() + oneDay) return null;
  if (date.getTime() < now.getTime() - 400 * oneDay) return null;
  return date;
}

function findDate(upper: string[], now: Date): Date | null {
  for (const u of upper) {
    const time = u.match(TIME);
    let m: RegExpMatchArray | null;
    if ((m = u.match(ISO_DATE))) {
      const r = buildDate(Number(m[3]), Number(m[2]) - 1, Number(m[1]), time, now);
      if (r) return r;
    }
    if ((m = u.match(NUMERIC_DATE))) {
      const r = buildDate(Number(m[1]), Number(m[2]) - 1, Number(m[3]), time, now);
      if (r) return r;
    }
    if ((m = u.match(TEXT_DATE)) && MONTH_CODES[m[2]] !== undefined) {
      const r = buildDate(Number(m[1]), MONTH_CODES[m[2]], Number(m[3]), time, now);
      if (r) return r;
    }
  }
  return null;
}

function largestAmount(lines: string[], upper: string[]): number | null {
  let max: number | null = null;
  upper.forEach((u, i) => {
    if (NOT_TOTAL.test(u) || HEADER_NOISE.test(u) || hasDateOrTime(u)) return;
    const v = lastAmount(lines[i]);
    if (v !== null && (max === null || v > max)) max = v;
  });
  return max;
}

export function parseReceipt(rawLines: string[], now: Date = new Date()): ParsedReceipt {
  const lines = rawLines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const upper = lines.map((l) => l.toUpperCase());

  const totalHit = findTotal(lines, upper);
  const cashCheck = findCashMinusChange(lines, upper);
  const items = findItems(lines, upper, totalHit?.index ?? lines.length);
  const itemsSum = items.reduce((sum, item) => sum + item.amount, 0);

  let total: number | null;
  let confidence: Confidence;
  if (totalHit) {
    total = totalHit.value;
    confidence = cashCheck === total || (items.length > 0 && itemsSum === total) ? 'high' : 'medium';
  } else if (cashCheck !== null) {
    total = cashCheck;
    confidence = 'medium';
  } else {
    total = largestAmount(lines, upper);
    confidence = 'low';
  }

  const text = upper.join('\n');
  return {
    merchant: findMerchant(lines, upper),
    total,
    date: findDate(upper, now),
    items,
    payment: PAYMENT_PATTERNS.find(([re]) => re.test(text))?.[1] ?? null,
    confidence,
    rawText: lines.join('\n'),
  };
}
