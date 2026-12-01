/**
 * Tipe domain murni, tidak bergantung pada database.
 * Semua logika bisnis (saldo, periode, anggaran) bekerja dengan tipe ini,
 * sehingga lapisan database (expo-sqlite) bisa diganti tanpa mengubah logika.
 */

/** Nominal uang SELALU bilangan bulat rupiah. Jangan pernah memakai float untuk uang. */
export type Rupiah = number;

export type AccountKind = 'bank' | 'ewallet' | 'cash';

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  initialBalance: Rupiah;
  color: string;
  isHiddenOnHome: boolean;
  sortOrder: number;
  /** Diarsipkan: tidak muncul di pilihan, tetapi riwayat lamanya tetap terbaca. */
  isArchived: boolean;
}

export type CategoryType = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  /** Nama SF Symbol, mis. "fork.knife". */
  icon: string;
  color: string;
  sortOrder: number;
  isArchived: boolean;
}

export type TransactionType = 'expense' | 'income' | 'transfer';

export type TransactionSource = 'manual' | 'receipt' | 'mutation' | 'ewallet';

export interface Transaction {
  id: string;
  type: TransactionType;
  /** Selalu positif; arah uang ditentukan oleh `type`. */
  amount: Rupiah;
  accountId: string;
  /** Hanya untuk transfer: akun tujuan. */
  toAccountId: string | null;
  /** Wajib untuk expense/income, null untuk transfer. */
  categoryId: string | null;
  note: string;
  /** Epoch milidetik. */
  occurredAt: number;
  source: TransactionSource;
  /** ID referensi impor (mutasi/struk) untuk mencegah duplikat. */
  externalRef: string | null;
  /** Nama file foto struk di folder dokumen aplikasi. */
  receiptFile: string | null;
}

export interface Budget {
  id: string;
  /** null = anggaran total semua pengeluaran. */
  categoryId: string | null;
  /** Batas per periode gajian. */
  amount: Rupiah;
}

export interface Bill {
  id: string;
  name: string;
  amount: Rupiah;
  /** Tanggal jatuh tempo tiap bulan (1–31; bulan pendek → hari terakhir). */
  dueDay: number;
  accountId: string;
  categoryId: string;
  isActive: boolean;
  /** Bulan terakhir dibayar, format "YYYY-MM". */
  lastPaidMonth: string | null;
}

export interface Goal {
  id: string;
  name: string;
  target: Rupiah;
  saved: Rupiah;
  /** Awal bulan target (epoch ms), atau null tanpa tenggat. */
  deadline: number | null;
  color: string;
}

export type WeekendRule = 'none' | 'previous-workday';

export interface Settings {
  /**
   * AWAL PERIODE anggaran 1–31 (nama lama "payday" dipertahankan agar data tersimpan tetap kompatibel).
   * 1 = per bulan kalender; 25 = dari gajian ke gajian. Bulan pendek → hari terakhir bulan itu.
   */
  payday: number;
  /** Tanggal gaji masuk 1–31, untuk pengingat gaji. Bisa berbeda dari awal periode. */
  salaryDay: number;
  weekendRule: WeekendRule;
  displayName: string;
  /** Kunci aplikasi dengan Face ID / kode sandi perangkat. */
  lockEnabled: boolean;
  /** Notifikasi lokal H-3 dan hari jatuh tempo tagihan. */
  billReminders: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  payday: 25,
  salaryDay: 25,
  weekendRule: 'none',
  displayName: '',
  lockEnabled: false,
  billReminders: false,
};
