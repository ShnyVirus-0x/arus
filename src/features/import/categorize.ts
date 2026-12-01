import type { Account, Category, CategoryType } from '@/domain/types';

/**
 * Saran kategori dari teks bebas (keterangan mutasi, nama toko, catatan).
 * Dicocokkan ke NAMA kategori bawaan; bila pengguna mengganti nama, saran jatuh ke "Lainnya".
 */
const RULES: { pattern: RegExp; category: string; type: CategoryType }[] = [
  { pattern: /\b(GAJI|PAYROLL|SALARY|THR)\b/i, category: 'Gaji', type: 'income' },
  { pattern: /\b(BONUS|INSENTIF)\b/i, category: 'Bonus', type: 'income' },
  { pattern: /\b(BUNGA|DIVIDEN|REKSA\s*DANA|BIBIT|AJAIB)\b/i, category: 'Investasi', type: 'income' },
  // Biaya bank selalu diperiksa paling awal: "Biaya transaksi bank Pembayaran Danatopup" adalah biaya, bukan top up.
  { pattern: /\b(BIAYA\s*(ADM|ADMIN|ADMINISTRASI|TRANSFER|TRF|KARTU|TRANSAKSI|TARIK)|ADM\s*BULANAN|BIAYA\s*BI-?FAST|TRANSFER\s*FEE\s*$)/i, category: 'Biaya Admin', type: 'expense' },
  { pattern: /\b(PLN|LISTRIK|PDAM|TELKOM|INDIHOME|BPJS|PULSA|PAKET\s*DATA|BIAYA\s*ADM|ADM\s*BULANAN|ASURANSI|CICILAN|ANGSURAN|NETFLIX|SPOTIFY|YOUTUBE)\b/i, category: 'Tagihan', type: 'expense' },
  { pattern: /\b(GOJEK|GO-?RIDE|GO-?CAR|GRAB\s*TRANSPORT|GRAB(?!\s*FOOD)|MAXIM|BENSIN|PERTAMINA|PERTAMAX|SPBU|SHELL|BP\s*AKR|VIVO|TOL|PARKIR|KRL|MRT|LRT|TRANSJAKARTA|KAI|TRAVELOKA|TIKET\.?COM|PEGIPEGI|GARUDA|LION|CITILINK|BLUEBIRD)\b/i, category: 'Transportasi', type: 'expense' },
  { pattern: /\b(RESTO|RESTORAN|WARTEG|WARUNG|KOPI|COFFEE|CAFE|BAKSO|SATE|NASI|MIE|GO-?FOOD|GRAB\s*FOOD|SHOPEEFOOD|MCD|KFC|SOLARIA|RM\.?|SUSHI|RAMEN|PIZZA|BURGER|CHATIME|STARBUCKS|JANJI\s*JIWA|KOPI\s*KENANGAN|MIXUE|HOKBEN|RICHEESE|BAKERY|ROTI|DIMSUM)\b/i, category: 'Makanan', type: 'expense' },
  { pattern: /\b(INDOMARET|IDM|ALFAMART|WATSONS|MINISO|ACE\s*HARDWARE|IKEA|UNIQLO|MATAHARI|H&M|ZARA|ALFAMIDI|SUPERINDO|HYPERMART|TRANSMART|TOKOPEDIA|SHOPEE|LAZADA|TIKTOK\s*SHOP|TOKO|MART|MINIMARKET)\b/i, category: 'Belanja', type: 'expense' },
  { pattern: /\b(APOTEK|APOTIK|KLINIK|RUMAH\s*SAKIT|RS\b|DOKTER|K-?24|KIMIA\s*FARMA|GUARDIAN|CENTURY|HALODOC)\b/i, category: 'Kesehatan', type: 'expense' },
  { pattern: /\b(SEKOLAH|KAMPUS|KURSUS|SPP|UKT|BUKU|GRAMEDIA)\b/i, category: 'Pendidikan', type: 'expense' },
  { pattern: /\b(BIOSKOP|CGV|XXI|CINEPOLIS|GAME|STEAM|KARAOKE)\b/i, category: 'Hiburan', type: 'expense' },
  // Paling akhir: transfer keluar yang tidak cocok aturan lain (bukan ke akun sendiri).
  { pattern: /\b(TRANSFER|TRSF|TRF|BI-?FAST|SKN|RTGS|ONLINE\s*TRANSFER)\b/i, category: 'Transfer Keluar', type: 'expense' },
];

export function suggestCategoryId(text: string, type: CategoryType, categories: Category[]): string | null {
  const ofType = categories.filter((c) => c.type === type);
  for (const rule of RULES) {
    if (rule.type !== type || !rule.pattern.test(text)) continue;
    const match = ofType.find((c) => c.name.toLowerCase() === rule.category.toLowerCase());
    if (match) return match.id;
  }
  return ofType.find((c) => c.name.toLowerCase() === 'lainnya')?.id ?? ofType[0]?.id ?? null;
}

/**
 * Transfer ke akun milik sendiri dari keterangan mutasi:
 *  - top up e-wallet ("TRSF ... DANA", "Pembayaran Danatopup", "Top Up OVO") → akun e-wallet itu
 *  - tarik tunai di ATM → akun tunai
 * Biaya ("Biaya transaksi bank ...") tidak pernah dianggap transfer.
 */
export function detectOwnTransferTarget(text: string, accounts: Account[], fromAccountId: string): string | null {
  const upper = text.toUpperCase();
  if (/^\s*BIAYA\b/.test(upper)) return null;
  const others = accounts.filter((a) => a.id !== fromAccountId);

  if (/\b(PENARIKAN\s*TUNAI|TARIK\s*TUNAI|TARIKAN\s*ATM|ATM\s*WITHDRAWAL)\b/.test(upper)) {
    return others.find((a) => a.kind === 'cash')?.id ?? null;
  }

  const isTopUp = /(TOP\s*UP|TOPUP|TRSF|TRANSFER|ISI\s*SALDO|BIFAST|BI-FAST)/.test(upper);
  if (!isTopUp) return null;
  const compact = upper.replace(/[^A-Z0-9]/g, '');
  const target = others.find((a) => {
    if (a.kind !== 'ewallet') return false;
    const name = a.name.toUpperCase().replace(/[^A-Z0-9]/g, '');
    // "DANATOPUP", "TOPUPDANA", "TOPUP OVO", "TRSF ... DANA"
    return name.length >= 3 && (compact.includes(`${name}TOPUP`) || compact.includes(`TOPUP${name}`) || new RegExp(`\\b${name}\\b`).test(upper.replace(/[^A-Z0-9 ]/g, ' ')));
  });
  return target?.id ?? null;
}
