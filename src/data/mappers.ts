import type { Account, Bill, Budget, Category, Goal, Transaction } from '@/domain/types';
import type { AccountModel, BillModel, BudgetModel, CategoryModel, GoalModel, TransactionModel } from '@/db/models';

/** Model DB → objek domain biasa (immutable, aman dipakai di UI dan logika). */

export const toAccount = (m: AccountModel): Account => ({
  id: m.id,
  name: m.name,
  kind: m.kind,
  initialBalance: m.initialBalance,
  color: m.color,
  isHiddenOnHome: m.isHiddenOnHome,
  sortOrder: m.sortOrder,
  isArchived: m.archivedAt != null,
});

export const toCategory = (m: CategoryModel): Category => ({
  id: m.id,
  name: m.name,
  type: m.type,
  icon: m.icon,
  color: m.color,
  sortOrder: m.sortOrder,
  isArchived: m.archivedAt != null,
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
  externalRef: m.externalRef ?? null,
  receiptFile: m.receiptFile ?? null,
});

export const toBudget = (m: BudgetModel): Budget => ({
  id: m.id,
  categoryId: m.categoryId ?? null,
  amount: m.amount,
});

export const toBill = (m: BillModel): Bill => ({
  id: m.id,
  name: m.name,
  amount: m.amount,
  dueDay: m.dueDay,
  accountId: m.accountId,
  categoryId: m.categoryId,
  isActive: m.isActive,
  lastPaidMonth: m.lastPaidMonth ?? null,
});

export const toGoal = (m: GoalModel): Goal => ({
  id: m.id,
  name: m.name,
  target: m.targetAmount,
  saved: m.savedAmount,
  deadline: m.deadline ?? null,
  color: m.color,
});
