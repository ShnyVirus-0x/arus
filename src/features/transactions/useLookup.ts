import { useMemo } from 'react';

import { observeAccounts, observeCategories } from '@/data/repositories';
import type { Account, Category } from '@/domain/types';
import { useObservable } from '@/hooks/useObservable';

import type { TransactionLookup } from './grouping';

const EMPTY_ACCOUNTS: Account[] = [];
const EMPTY_CATEGORIES: Category[] = [];

/**
 * Akun & kategori. `lookup` memuat SEMUA (termasuk diarsipkan) agar riwayat lama tetap
 * menampilkan nama yang benar; `activeAccounts`/`activeCategories` untuk pilihan di form.
 */
export function useLookup() {
  const allAccounts = useObservable(observeAccounts, [], EMPTY_ACCOUNTS);
  const allCategories = useObservable(observeCategories, [], EMPTY_CATEGORIES);

  return useMemo(() => {
    const lookup: TransactionLookup = {
      accounts: new Map(allAccounts.map((a) => [a.id, a])),
      categories: new Map(allCategories.map((c) => [c.id, c])),
    };
    return {
      allAccounts,
      allCategories,
      accounts: allAccounts.filter((a) => !a.isArchived),
      categories: allCategories.filter((c) => !c.isArchived),
      lookup,
    };
  }, [allAccounts, allCategories]);
}
