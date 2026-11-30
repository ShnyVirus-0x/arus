import { Q } from '@nozbe/watermelondb';
import { map, type Observable } from 'rxjs';

import { database } from '@/db';
import { AccountModel, BudgetModel, CategoryModel, TransactionModel } from '@/db/models';
import type { Account, Budget, Category, Transaction, TransactionSource, TransactionType } from '@/domain/types';
import { isValidAmount } from '@/lib/money';

import { toAccount, toBudget, toCategory, toTransaction } from './mappers';

/*
 * Satu-satunya tempat yang berbicara dengan WatermelonDB.
 * Jika database diganti (mis. expo-sqlite + Drizzle), cukup file ini dan src/db yang berubah.
 */

const accounts = () => database.get<AccountModel>('accounts');
const categories = () => database.get<CategoryModel>('categories');
const transactions = () => database.get<TransactionModel>('transactions');
const budgets = () => database.get<BudgetModel>('budgets');

const TX_COLUMNS = ['type', 'amount', 'account_id', 'to_account_id', 'category_id', 'note', 'occurred_at'];

// ---------- baca (reaktif) ----------

export function observeAccounts(): Observable<Account[]> {
  return accounts()
    .query(Q.where('archived_at', null), Q.sortBy('sort_order', Q.asc))
    .observeWithColumns(['name', 'initial_balance', 'is_hidden_on_home', 'sort_order', 'color'])
    .pipe(map((rows) => rows.map(toAccount)));
}

export function observeCategories(): Observable<Category[]> {
  return categories()
    .query(Q.where('archived_at', null), Q.sortBy('sort_order', Q.asc))
    .observeWithColumns(['name', 'icon', 'color', 'sort_order'])
    .pipe(map((rows) => rows.map(toCategory)));
}

/** Semua transaksi, untuk menghitung saldo. */
export function observeAllTransactions(): Observable<Transaction[]> {
  return transactions()
    .query()
    .observeWithColumns(TX_COLUMNS)
    .pipe(map((rows) => rows.map(toTransaction)));
}

/** Transaksi dalam rentang [start, end), terbaru di atas. */
export function observeTransactionsBetween(start: Date, end: Date): Observable<Transaction[]> {
  return transactions()
    .query(
      Q.where('occurred_at', Q.gte(start.getTime())),
      Q.where('occurred_at', Q.lt(end.getTime())),
      Q.sortBy('occurred_at', Q.desc),
    )
    .observeWithColumns(TX_COLUMNS)
    .pipe(map((rows) => rows.map(toTransaction)));
}

export function observeBudgets(): Observable<Budget[]> {
  return budgets()
    .query()
    .observeWithColumns(['amount', 'category_id'])
    .pipe(map((rows) => rows.map(toBudget)));
}

// ---------- tulis ----------

export interface NewTransactionInput {
  type: TransactionType;
  amount: number;
  accountId: string;
  toAccountId?: string | null;
  categoryId?: string | null;
  note?: string;
  occurredAt: number;
  source?: TransactionSource;
  externalRef?: string | null;
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

/** Validasi di lapisan data: UI boleh salah, database tidak boleh menyimpan data rusak. */
function validate(input: NewTransactionInput): void {
  if (!isValidAmount(input.amount)) throw new ValidationError('Nominal harus lebih dari Rp 0.');
  if (!input.accountId) throw new ValidationError('Pilih akun.');
  if (input.type === 'transfer') {
    if (!input.toAccountId) throw new ValidationError('Pilih akun tujuan transfer.');
    if (input.toAccountId === input.accountId) throw new ValidationError('Akun asal dan tujuan tidak boleh sama.');
  } else if (!input.categoryId) {
    throw new ValidationError('Pilih kategori.');
  }
  if (!Number.isFinite(input.occurredAt)) throw new ValidationError('Tanggal tidak valid.');
  if ((input.note ?? '').length > 500) throw new ValidationError('Catatan maksimal 500 karakter.');
}

export async function createTransaction(input: NewTransactionInput): Promise<string> {
  validate(input);
  return database.write(async () => {
    const record = await transactions().create((t) => {
      t.type = input.type;
      t.amount = input.amount;
      t.accountId = input.accountId;
      t.toAccountId = input.type === 'transfer' ? (input.toAccountId ?? null) : null;
      t.categoryId = input.type === 'transfer' ? null : (input.categoryId ?? null);
      t.note = (input.note ?? '').trim();
      t.occurredAt = input.occurredAt;
      t.source = input.source ?? 'manual';
      t.externalRef = input.externalRef ?? null;
    });
    return record.id;
  });
}

export async function deleteTransaction(id: string): Promise<void> {
  await database.write(async () => {
    const record = await transactions().find(id);
    // Hapus permanen. (Sinkronisasi tidak dipakai, jadi markAsDeleted tidak perlu.)
    await record.destroyPermanently();
  });
}

/**
 * "Cocokkan saldo": pengguna memasukkan saldo asli (mis. dari Livin'), lalu saldo awal
 * akun disesuaikan sehingga saldo terhitung = saldo asli. Riwayat transaksi tidak diubah.
 */
export async function reconcileAccountBalance(accountId: string, actualBalance: number, computedBalance: number): Promise<void> {
  if (!Number.isSafeInteger(actualBalance)) throw new ValidationError('Saldo tidak valid.');
  await database.write(async () => {
    const account = await accounts().find(accountId);
    const delta = actualBalance - computedBalance;
    await account.update((a) => {
      a.initialBalance = a.initialBalance + delta;
    });
  });
}

/** Mengatur anggaran total (categoryId null) atau per kategori. */
export async function setBudget(categoryId: string | null, amount: number): Promise<void> {
  if (!isValidAmount(amount)) throw new ValidationError('Anggaran harus lebih dari Rp 0.');
  await database.write(async () => {
    const [existing] = await budgets().query(Q.where('category_id', categoryId)).fetch();
    if (existing) {
      await existing.update((b) => {
        b.amount = amount;
      });
    } else {
      await budgets().create((b) => {
        b.categoryId = categoryId;
        b.amount = amount;
      });
    }
  });
}
