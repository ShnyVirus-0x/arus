import { useMemo } from 'react';

import { observeAccounts, observeCategories } from '@/data/repositories';
import type { Account, Category } from '@/domain/types';
import { useObservable } from '@/hooks/useObservable';

import type { TransactionLookup } from './grouping';

const EMPTY_ACCOUNTS: Account[] = [];
const EMPTY_CATEGORIES: Category[] = [];

/** Akun & kategori aktif beserta peta id → objek untuk lookup cepat O(1) di daftar. */
export function useLookup() {
  const accounts = useObservable(observeAccounts, [], EMPTY_ACCOUNTS);
  const categories = useObservable(observeCategories, [], EMPTY_CATEGORIES);

  const lookup = useMemo<TransactionLookup>(
    () => ({
      accounts: new Map(accounts.map((a) => [a.id, a])),
      categories: new Map(categories.map((c) => [c.id, c])),
    }),
    [accounts, categories],
  );

  return { accounts, categories, lookup };
}
