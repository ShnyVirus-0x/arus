import type { Account, Category, CategoryType } from '@/domain/types';

/**
 * Saran kategori dari teks bebas (keterangan mutasi, nama toko, catatan).
 * Dicocokkan ke NAMA kategori bawaan; bila pengguna mengganti nama, saran jatuh ke "Lainnya".
 */
const RULES: { pattern: RegExp; category: string; type: CategoryType }[] = [
  { pattern: /\b(GAJI|PAYROLL|SALARY|THR)\b/i, category: 'Gaji', type: 'income' },
  { pattern: /\b(BONUS|INSENTIF)\b/i, category: 'Bonus', type: 'income' },
  { pattern: /\b(BUNGA|DIVIDEN|REKSA\s*DANA|BIBIT|AJAIB)\b/i, category: 'Investasi', type: 'income' },
  { pattern: /\b(BIAYA\s*(ADM|ADMIN|ADMINISTRASI|TRANSFER|TRF|KARTU)|ADM\s*BULANAN|BIAYA\s*BI-?FAST)\b/i, category: 'Biaya Admin', type: 'expense' },
  { pattern: /\b(PLN|LISTRIK|PDAM|TELKOM|INDIHOME|BPJS|PULSA|PAKET\s*DATA|BIAYA\s*ADM|ADM\s*BULANAN|ASURANSI|CICILAN|ANGSURAN|NETFLIX|SPOTIFY|YOUTUBE)\b/i, category: 'Tagihan', type: 'expense' },
  { pattern: /\b(GOJEK|GO-?RIDE|GO-?CAR|GRAB|MAXIM|BENSIN|PERTAMINA|SHELL|TOL|PARKIR|KRL|MRT|TRANSJAKARTA|KAI)\b/i, category: 'Transportasi', type: 'expense' },
  { pattern: /\b(RESTO|RESTORAN|WARTEG|WARUNG|KOPI|COFFEE|CAFE|BAKSO|SATE|NASI|MIE|GO-?FOOD|GRABFOOD|SHOPEEFOOD|MCD|KFC|SOLARIA|RM\.?)\b/i, category: 'Makanan', type: 'expense' },
  { pattern: /\b(INDOMARET|ALFAMART|ALFAMIDI|SUPERINDO|HYPERMART|TRANSMART|TOKOPEDIA|SHOPEE|LAZADA|TIKTOK\s*SHOP|TOKO|MART|MINIMARKET)\b/i, category: 'Belanja', type: 'expense' },
  { pattern: /\b(APOTEK|APOTIK|KLINIK|RUMAH\s*SAKIT|RS\b|DOKTER|K-?24|KIMIA\s*FARMA|GUARDIAN)\b/i, category: 'Kesehatan', type: 'expense' },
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

/** Transfer dari bank ke e-wallet milik sendiri ("TRSF ... DANA") → akun e-wallet tujuan. */
export function detectOwnTransferTarget(text: string, accounts: Account[], fromAccountId: string): string | null {
  const upper = text.toUpperCase();
  const isTopUp = /\b(TOP\s*UP|TOPUP|TRSF|TRANSFER|ISI\s*SALDO|BIFAST|BI-FAST)\b/.test(upper);
  if (!isTopUp) return null;
  const target = accounts.find(
    (a) => a.id !== fromAccountId && a.kind === 'ewallet' && new RegExp(`\\b${a.name.replace(/[^A-Z0-9]/gi, '')}\\b`, 'i').test(upper.replace(/[^A-Z0-9 ]/g, ' ')),
  );
  return target?.id ?? null;
}
