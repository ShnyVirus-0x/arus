import { Model } from '@nozbe/watermelondb';
import { date, field, readonly, text } from '@nozbe/watermelondb/decorators';

import type { AccountKind, CategoryType, TransactionSource, TransactionType } from '@/domain/types';

/*
 * Model WatermelonDB. Dipakai HANYA di folder src/data (repository).
 * Layar dan logika bisnis menerima tipe domain biasa dari src/domain/types.ts.
 *
 * Catatan: field sengaja TANPA tanda "!" — Babel menolak "field!: T" bila memakai decorator.
 * (strictPropertyInitialization dimatikan di tsconfig khusus untuk alasan ini.)
 */

export class AccountModel extends Model {
  static table = 'accounts';

  @text('name') name: string;
  @field('kind') kind: AccountKind;
  @field('initial_balance') initialBalance: number;
  @field('color') color: string;
  @field('is_hidden_on_home') isHiddenOnHome: boolean;
  @field('sort_order') sortOrder: number;
  @field('archived_at') archivedAt: number | null;
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}

export class CategoryModel extends Model {
  static table = 'categories';

  @text('name') name: string;
  @field('type') type: CategoryType;
  @field('icon') icon: string;
  @field('color') color: string;
  @field('sort_order') sortOrder: number;
  @field('archived_at') archivedAt: number | null;
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}

export class TransactionModel extends Model {
  static table = 'transactions';

  @field('type') type: TransactionType;
  @field('amount') amount: number;
  @field('account_id') accountId: string;
  @field('to_account_id') toAccountId: string | null;
  @field('category_id') categoryId: string | null;
  @text('note') note: string;
  @field('occurred_at') occurredAt: number;
  @field('source') source: TransactionSource;
  @field('external_ref') externalRef: string | null;
  @field('receipt_file') receiptFile: string | null;
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}

export class BudgetModel extends Model {
  static table = 'budgets';

  @field('category_id') categoryId: string | null;
  @field('amount') amount: number;
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}

export class BillModel extends Model {
  static table = 'bills';

  @text('name') name: string;
  @field('amount') amount: number;
  @field('due_day') dueDay: number;
  @field('account_id') accountId: string;
  @field('category_id') categoryId: string;
  @field('is_active') isActive: boolean;
  @field('last_paid_month') lastPaidMonth: string | null;
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}

export class GoalModel extends Model {
  static table = 'goals';

  @text('name') name: string;
  @field('target_amount') targetAmount: number;
  @field('saved_amount') savedAmount: number;
  @field('deadline') deadline: number | null;
  @field('color') color: string;
  @field('archived_at') archivedAt: number | null;
  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}

export const modelClasses = [AccountModel, CategoryModel, TransactionModel, BudgetModel, BillModel, GoalModel];
