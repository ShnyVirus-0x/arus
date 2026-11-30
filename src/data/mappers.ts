import type { Account, Bill, Budget, Category, Goal, Transaction } from '@/domain/types';

/** Baris SQL (snake_case) → objek domain (camelCase). Boolean SQLite = 0/1. */

export interface AccountRow {
  id: string;
  name: string;
  kind: Account['kind'];
  initial_balance: number;
  color: string;
  is_hidden_on_home: number;
  sort_order: number;
  archived_at: number | null;
}

export interface CategoryRow {
  id: string;
  name: string;
  type: Category['type'];
  icon: string;
  color: string;
  sort_order: number;
  archived_at: number | null;
}

export interface TransactionRow {
  id: string;
  type: Transaction['type'];
  amount: number;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  note: string;
  occurred_at: number;
  source: Transaction['source'];
  external_ref: string | null;
  receipt_file: string | null;
}

export interface BudgetRow {
  id: string;
  category_id: string | null;
  amount: number;
}

export interface BillRow {
  id: string;
  name: string;
  amount: number;
  due_day: number;
  account_id: string;
  category_id: string;
  is_active: number;
  last_paid_month: string | null;
}

export interface GoalRow {
  id: string;
  name: string;
  target_amount: number;
  saved_amount: number;
  deadline: number | null;
  color: string;
}

export const toAccount = (r: AccountRow): Account => ({
  id: r.id,
  name: r.name,
  kind: r.kind,
  initialBalance: r.initial_balance,
  color: r.color,
  isHiddenOnHome: r.is_hidden_on_home === 1,
  sortOrder: r.sort_order,
  isArchived: r.archived_at != null,
});

export const toCategory = (r: CategoryRow): Category => ({
  id: r.id,
  name: r.name,
  type: r.type,
  icon: r.icon,
  color: r.color,
  sortOrder: r.sort_order,
  isArchived: r.archived_at != null,
});

export const toTransaction = (r: TransactionRow): Transaction => ({
  id: r.id,
  type: r.type,
  amount: r.amount,
  accountId: r.account_id,
  toAccountId: r.to_account_id,
  categoryId: r.category_id,
  note: r.note,
  occurredAt: r.occurred_at,
  source: r.source,
  externalRef: r.external_ref,
  receiptFile: r.receipt_file,
});

export const toBudget = (r: BudgetRow): Budget => ({ id: r.id, categoryId: r.category_id, amount: r.amount });

export const toBill = (r: BillRow): Bill => ({
  id: r.id,
  name: r.name,
  amount: r.amount,
  dueDay: r.due_day,
  accountId: r.account_id,
  categoryId: r.category_id,
  isActive: r.is_active === 1,
  lastPaidMonth: r.last_paid_month,
});

export const toGoal = (r: GoalRow): Goal => ({
  id: r.id,
  name: r.name,
  target: r.target_amount,
  saved: r.saved_amount,
  deadline: r.deadline,
  color: r.color,
});
