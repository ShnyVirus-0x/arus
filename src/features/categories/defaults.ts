import type { SFSymbol } from 'expo-symbols';

import type { AccountKind, CategoryType } from '@/domain/types';

export interface DefaultCategory {
  key: string;
  name: string;
  type: CategoryType;
  icon: SFSymbol;
  color: string;
  /** Versi seed saat kategori ini ditambahkan (default 1). Pengguna lama mendapatkannya lewat upgrade seed. */
  since?: number;
}

/** Kategori awal. Bisa diubah pengguna; `key` hanya dipakai saat seeding. */
export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { key: 'food', name: 'Makanan', type: 'expense', icon: 'fork.knife', color: '#2F5BEA' },
  { key: 'transport', name: 'Transportasi', type: 'expense', icon: 'car.fill', color: '#0F766E' },
  { key: 'shopping', name: 'Belanja', type: 'expense', icon: 'bag.fill', color: '#7E22CE' },
  { key: 'bills', name: 'Tagihan', type: 'expense', icon: 'bolt.fill', color: '#B45309' },
  { key: 'fun', name: 'Hiburan', type: 'expense', icon: 'play.circle.fill', color: '#BE185D' },
  { key: 'health', name: 'Kesehatan', type: 'expense', icon: 'heart.fill', color: '#B91C1C' },
  { key: 'education', name: 'Pendidikan', type: 'expense', icon: 'book.fill', color: '#1D4ED8' },
  { key: 'transfer-out', name: 'Transfer Keluar', type: 'expense', icon: 'arrow.up.right', color: '#0E7490', since: 2 },
  { key: 'admin-fee', name: 'Biaya Admin', type: 'expense', icon: 'building.columns.fill', color: '#64748B', since: 2 },
  { key: 'other-expense', name: 'Lainnya', type: 'expense', icon: 'ellipsis.circle.fill', color: '#475569' },
  { key: 'salary', name: 'Gaji', type: 'income', icon: 'briefcase.fill', color: '#0F7B53' },
  { key: 'bonus', name: 'Bonus', type: 'income', icon: 'gift.fill', color: '#B45309' },
  { key: 'investment', name: 'Investasi', type: 'income', icon: 'chart.line.uptrend.xyaxis', color: '#1D4ED8' },
  { key: 'side', name: 'Sampingan', type: 'income', icon: 'wallet.pass.fill', color: '#7E22CE' },
  { key: 'other-income', name: 'Lainnya', type: 'income', icon: 'ellipsis.circle.fill', color: '#475569' },
];

export const TRANSFER_OUT_CATEGORY = 'Transfer Keluar';
export const ADMIN_FEE_CATEGORY = 'Biaya Admin';

export interface DefaultAccount {
  name: string;
  kind: AccountKind;
  color: string;
  isHiddenOnHome: boolean;
}

/** Saldo awal 0; pengguna mengisinya di Kelola akun (atau lewat "Cocokkan saldo"). */
export const DEFAULT_ACCOUNTS: DefaultAccount[] = [
  { name: 'Mandiri', kind: 'bank', color: '#075985', isHiddenOnHome: false },
  { name: 'Tunai', kind: 'cash', color: '#0F7B53', isHiddenOnHome: false },
  { name: 'DANA', kind: 'ewallet', color: '#2F5BEA', isHiddenOnHome: true },
  { name: 'OVO', kind: 'ewallet', color: '#6D28D9', isHiddenOnHome: true },
];

export const ACCOUNT_KIND_ICON: Record<AccountKind, SFSymbol> = {
  bank: 'building.columns.fill',
  ewallet: 'wallet.pass.fill',
  cash: 'banknote.fill',
};

export const ACCOUNT_KIND_LABEL: Record<AccountKind, string> = {
  bank: 'Rekening bank',
  ewallet: 'E-wallet',
  cash: 'Tunai',
};
