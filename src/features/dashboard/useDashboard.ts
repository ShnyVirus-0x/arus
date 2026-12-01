import { useMemo } from 'react';

import { observeAllTransactions, observeBudgets, observeTransactionsBetween } from '@/data/repositories';
import { useSettings } from '@/data/settings';
import type { Account, Budget, Rupiah, Transaction } from '@/domain/types';
import { computeBalances, computeCashflow, spentByCategory, totalBalance } from '@/features/accounts/balance';
import { budgetProgress, safeDailySpend, type BudgetProgress } from '@/features/budget/budgetMath';
import { getPayPeriod, getPreviousPayPeriod, isInPeriod } from '@/features/budget/period';
import { useLookup } from '@/features/transactions/useLookup';
import { useObservable } from '@/hooks/useObservable';
import { useToday } from '@/hooks/useToday';

const EMPTY_TX: Transaction[] = [];
const EMPTY_BUDGETS: Budget[] = [];

export interface AccountRow {
  key: string;
  name: string;
  subtitle: string;
  color: string;
  kind: Account['kind'];
  balance: Rupiah;
  /** Null untuk baris gabungan e-wallet tersembunyi. */
  account: Account | null;
}

export function useDashboard() {
  const today = useToday();
  const settings = useSettings();
  const { accounts, categories, lookup } = useLookup();

  // Periode dihitung ulang setiap "hari ini" berganti → otomatis pindah tiap tanggal gajian.
  const period = useMemo(
    () => getPayPeriod(today, settings.payday, settings.weekendRule),
    [today, settings.payday, settings.weekendRule],
  );

  const allTx = useObservable(observeAllTransactions, [], EMPTY_TX);
  const periodTx = useObservable(
    () => observeTransactionsBetween(period.start, period.end),
    [period.start.getTime(), period.end.getTime()],
    EMPTY_TX,
  );
  const budgets = useObservable(observeBudgets, [], EMPTY_BUDGETS);

  return useMemo(() => {
    const balances = computeBalances(accounts, allTx);
    const cashflow = computeCashflow(periodTx);
    const spent = spentByCategory(periodTx);

    // Akun yang disembunyikan (mis. e-wallet jarang dipakai) digabung jadi satu baris.
    const rows: AccountRow[] = [];
    const hidden = accounts.filter((a) => a.isHiddenOnHome);
    for (const a of accounts) {
      if (a.isHiddenOnHome) continue;
      rows.push({ key: a.id, name: a.name, subtitle: kindLabel(a.kind), color: a.color, kind: a.kind, balance: balances.get(a.id) ?? 0, account: a });
    }
    if (hidden.length > 0) {
      rows.push({
        key: 'hidden-group',
        name: hidden.every((a) => a.kind === 'ewallet') ? 'E-wallet' : 'Akun lain',
        subtitle: hidden.map((a) => a.name).join(' & '),
        color: '#6D28D9',
        kind: 'ewallet',
        balance: hidden.reduce((s, a) => s + (balances.get(a.id) ?? 0), 0),
        account: null,
      });
    }

    const totalBudget = budgets.find((b) => b.categoryId === null);
    const progress: BudgetProgress | null = totalBudget ? budgetProgress(totalBudget.amount, cashflow.expense) : null;
    const criticalCategories = budgets.filter(
      (b) => b.categoryId && budgetProgress(b.amount, spent.get(b.categoryId) ?? 0).status !== 'safe',
    ).length;

    // Pembanding cepat di Beranda: total periode gajian sebelumnya (mis. 25 Okt – 24 Nov).
    const previousPeriod = getPreviousPayPeriod(period, settings.payday, settings.weekendRule);
    const previousCashflow = computeCashflow(allTx.filter((t) => isInPeriod(t.occurredAt, previousPeriod)));

    const recent = [...allTx].sort((a, b) => b.occurredAt - a.occurredAt).slice(0, 5);

    return {
      today,
      settings,
      period,
      lookup,
      balances,
      total: totalBalance(balances),
      accountCount: accounts.length,
      rows,
      cashflow,
      previousPeriod,
      previousCashflow,
      progress,
      safeDaily: progress ? safeDailySpend(progress.remaining, period.daysLeft) : 0,
      criticalCategories,
      recent,
      transactions: allTx,
      // Kategori gaji = pemasukan bernama "Gaji" (kategori bawaan; bisa diganti nama oleh pengguna).
      salaryCategoryId: categories.find((c) => c.type === 'income' && c.name.trim().toLowerCase() === 'gaji')?.id ?? null,
    };
  }, [accounts, categories, allTx, periodTx, budgets, lookup, period, settings, today]);
}

function kindLabel(kind: Account['kind']): string {
  return kind === 'bank' ? 'Rekening bank' : kind === 'cash' ? 'Dompet fisik' : 'E-wallet';
}
