/**
 * Tipe domain murni, tidak bergantung pada database.
 * Semua logika bisnis (saldo, periode, anggaran) bekerja dengan tipe ini,
 * sehingga lapisan database (WatermelonDB) bisa diganti tanpa mengubah logika.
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
}

export interface Budget {
  id: string;
  /** null = anggaran total semua pengeluaran. */
  categoryId: string | null;
  /** Batas per periode gajian. */
  amount: Rupiah;
}

export type WeekendRule = 'none' | 'previous-workday';

export interface Settings {
  /** Tanggal gajian 1–31. Untuk bulan yang lebih pendek dipakai hari terakhir bulan itu. */
  payday: number;
  weekendRule: WeekendRule;
  displayName: string;
}

export const DEFAULT_SETTINGS: Settings = {
  payday: 25,
  weekendRule: 'none',
  displayName: '',
};
