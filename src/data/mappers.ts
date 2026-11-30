import type { Account, Budget, Category, Transaction } from '@/domain/types';
import type { AccountModel, BudgetModel, CategoryModel, TransactionModel } from '@/db/models';

/** Model DB → objek domain biasa (immutable, aman dipakai di UI dan logika). */

export const toAccount = (m: AccountModel): Account => ({
  id: m.id,
  name: m.name,
  kind: m.kind,
  initialBalance: m.initialBalance,
  color: m.color,
  isHiddenOnHome: m.isHiddenOnHome,
  sortOrder: m.sortOrder,
});

export const toCategory = (m: CategoryModel): Category => ({
  id: m.id,
  name: m.name,
  type: m.type,
  icon: m.icon,
  color: m.color,
  sortOrder: m.sortOrder,
});

export const toTransaction = (m: TransactionModel): Transaction => ({
  id: m.id,
  type: m.type,
  amount: m.amount,
  accountId: m.accountId,
  toAccountId: m.toAccountId ?? null,
  categoryId: m.categoryId ?? null,
  note: m.note ?? '',
  occurredAt: m.occurredAt,
  source: m.source,
});

export const toBudget = (m: BudgetModel): Budget => ({
  id: m.id,
  categoryId: m.categoryId ?? null,
  amount: m.amount,
});
