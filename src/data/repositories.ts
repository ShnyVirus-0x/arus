import { map, type Observable } from 'rxjs';

import { db, live, notify } from '@/db';
import type { BindValue, SqlExecutor } from '@/db/types';
import type {
  Account,
  AccountKind,
  Bill,
  Budget,
  Category,
  CategoryType,
  Goal,
  Transaction,
  TransactionSource,
  TransactionType,
} from '@/domain/types';
import type { BackupData } from '@/features/backup/backup';
import { monthKey } from '@/features/plans/bills';
import { isValidAmount } from '@/lib/money';

import {
  toAccount,
  toBill,
  toBudget,
  toCategory,
  toGoal,
  toTransaction,
  type AccountRow,
  type BillRow,
  type BudgetRow,
  type CategoryRow,
  type GoalRow,
  type TransactionRow,
} from './mappers';

/*
 * Satu-satunya tempat yang menulis SQL. Layar & logika bisnis memakai tipe domain saja.
 * Semua nilai dari pengguna dikirim sebagai parameter terikat (?), tidak pernah
 * disambung ke string SQL, sehingga aman dari SQL injection.
 */

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} tidak ditemukan.`);
    this.name = 'NotFoundError';
  }
}

function requireName(name: string, what: string, max = 40): string {
  const trimmed = name.trim();
  if (!trimmed) throw new ValidationError(`Nama ${what} wajib diisi.`);
  if (trimmed.length > max) throw new ValidationError(`Nama ${what} maksimal ${max} karakter.`);
  return trimmed;
}

const now = () => Date.now();

async function mustFind<T>(tx: SqlExecutor, sql: string, id: string, what: string): Promise<T> {
  const row = await tx.first<T>(sql, [id]);
  if (!row) throw new NotFoundError(what);
  return row;
}

// =====================================================================
// Key-value (pengaturan, penanda seed)
// =====================================================================

export async function kvGet<T>(key: string): Promise<T | undefined> {
  const row = await db().first<{ value: string }>('SELECT value FROM kv WHERE key = ?', [key]);
  return row ? (JSON.parse(row.value) as T) : undefined;
}

export async function kvSet(key: string, value: unknown, tx: SqlExecutor = db()): Promise<void> {
  await tx.run('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, JSON.stringify(value)]);
}

// =====================================================================
// Akun
// =====================================================================

/** Termasuk yang diarsipkan (untuk lookup riwayat). Pilihan di UI memfilter `isArchived`. */
export function observeAccounts(): Observable<Account[]> {
  return live(['accounts'], () => db().all<AccountRow>('SELECT * FROM accounts ORDER BY sort_order, created_at')).pipe(map((rows) => rows.map(toAccount)));
}

export interface AccountInput {
  name: string;
  kind: AccountKind;
  color: string;
  isHiddenOnHome: boolean;
  initialBalance?: number;
}

export async function createAccount(input: AccountInput): Promise<string> {
  const name = requireName(input.name, 'akun');
  const initial = input.initialBalance ?? 0;
  if (!Number.isSafeInteger(initial)) throw new ValidationError('Saldo awal tidak valid.');
  const id = db().newId();
  await db().transaction(async (tx) => {
    const row = await tx.first<{ n: number }>('SELECT COUNT(*) AS n FROM accounts');
    const t = now();
    await tx.run(
      `INSERT INTO accounts (id, name, kind, initial_balance, color, is_hidden_on_home, sort_order, archived_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      [id, name, input.kind, initial, input.color, input.isHiddenOnHome, row?.n ?? 0, t, t],
    );
  });
  notify('accounts');
  return id;
}

export async function updateAccount(id: string, input: Omit<AccountInput, 'initialBalance'>): Promise<void> {
  const name = requireName(input.name, 'akun');
  await db().run('UPDATE accounts SET name = ?, kind = ?, color = ?, is_hidden_on_home = ?, updated_at = ? WHERE id = ?', [
    name,
    input.kind,
    input.color,
    input.isHiddenOnHome,
    now(),
    id,
  ]);
  notify('accounts');
}

export async function setAccountArchived(id: string, archived: boolean): Promise<void> {
  await db().run('UPDATE accounts SET archived_at = ?, updated_at = ? WHERE id = ?', [archived ? now() : null, now(), id]);
  notify('accounts');
}

/**
 * "Cocokkan saldo": saldo awal disesuaikan sehingga saldo terhitung = saldo asli.
 * Riwayat transaksi tidak diubah.
 */
export async function reconcileAccountBalance(accountId: string, actualBalance: number, computedBalance: number): Promise<void> {
  if (!Number.isSafeInteger(actualBalance)) throw new ValidationError('Saldo tidak valid.');
  await db().transaction(async (tx) => {
    await mustFind<AccountRow>(tx, 'SELECT * FROM accounts WHERE id = ?', accountId, 'Akun');
    await tx.run('UPDATE accounts SET initial_balance = initial_balance + ?, updated_at = ? WHERE id = ?', [actualBalance - computedBalance, now(), accountId]);
  });
  notify('accounts');
}

// =====================================================================
// Kategori
// =====================================================================

export function observeCategories(): Observable<Category[]> {
  return live(['categories'], () => db().all<CategoryRow>('SELECT * FROM categories ORDER BY sort_order, created_at')).pipe(map((rows) => rows.map(toCategory)));
}

export interface CategoryInput {
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
}

export async function createCategory(input: CategoryInput): Promise<string> {
  const name = requireName(input.name, 'kategori', 24);
  const id = db().newId();
  await db().transaction(async (tx) => {
    const row = await tx.first<{ n: number }>('SELECT COUNT(*) AS n FROM categories');
    const t = now();
    await tx.run(
      `INSERT INTO categories (id, name, type, icon, color, sort_order, archived_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      [id, name, input.type, input.icon, input.color, row?.n ?? 0, t, t],
    );
  });
  notify('categories');
  return id;
}

export async function updateCategory(id: string, input: Omit<CategoryInput, 'type'>): Promise<void> {
  const name = requireName(input.name, 'kategori', 24);
  await db().run('UPDATE categories SET name = ?, icon = ?, color = ?, updated_at = ? WHERE id = ?', [name, input.icon, input.color, now(), id]);
  notify('categories');
}

export async function setCategoryArchived(id: string, archived: boolean): Promise<void> {
  await db().run('UPDATE categories SET archived_at = ?, updated_at = ? WHERE id = ?', [archived ? now() : null, now(), id]);
  notify('categories');
}

// =====================================================================
// Transaksi
// =====================================================================

/** Semua transaksi, untuk menghitung saldo. */
export function observeAllTransactions(): Observable<Transaction[]> {
  return live(['transactions'], () => db().all<TransactionRow>('SELECT * FROM transactions ORDER BY occurred_at DESC')).pipe(map((rows) => rows.map(toTransaction)));
}

/** Transaksi dalam rentang [start, end), terbaru di atas. */
export function observeTransactionsBetween(start: Date, end: Date): Observable<Transaction[]> {
  return live(['transactions'], () =>
    db().all<TransactionRow>('SELECT * FROM transactions WHERE occurred_at >= ? AND occurred_at < ? ORDER BY occurred_at DESC', [start.getTime(), end.getTime()]),
  ).pipe(map((rows) => rows.map(toTransaction)));
}

export async function getTransaction(id: string): Promise<Transaction | null> {
  const row = await db().first<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [id]);
  return row ? toTransaction(row) : null;
}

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
  receiptFile?: string | null;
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

/** Nilai kolom yang bergantung pada jenis (transfer tanpa kategori, non-transfer tanpa tujuan). */
function txFields(input: NewTransactionInput) {
  const isTransfer = input.type === 'transfer';
  return {
    toAccountId: isTransfer ? (input.toAccountId ?? null) : null,
    categoryId: isTransfer ? null : (input.categoryId ?? null),
    note: (input.note ?? '').trim(),
  };
}

const INSERT_TX = `INSERT INTO transactions
  (id, type, amount, account_id, to_account_id, category_id, note, occurred_at, source, external_ref, receipt_file, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

function insertTxParams(id: string, input: NewTransactionInput, defaultSource: TransactionSource): BindValue[] {
  const f = txFields(input);
  const t = now();
  return [id, input.type, input.amount, input.accountId, f.toAccountId, f.categoryId, f.note, input.occurredAt, input.source ?? defaultSource, input.externalRef ?? null, input.receiptFile ?? null, t, t];
}

export async function createTransaction(input: NewTransactionInput): Promise<string> {
  validate(input);
  const id = db().newId();
  await db().run(INSERT_TX, insertTxParams(id, input, 'manual'));
  notify('transactions');
  return id;
}

/** Edit transaksi; sumber & referensi impor tidak berubah. */
export async function updateTransaction(id: string, input: NewTransactionInput): Promise<void> {
  validate(input);
  const f = txFields(input);
  await db().transaction(async (tx) => {
    await mustFind<TransactionRow>(tx, 'SELECT * FROM transactions WHERE id = ?', id, 'Transaksi');
    await tx.run(
      `UPDATE transactions SET type = ?, amount = ?, account_id = ?, to_account_id = ?, category_id = ?, note = ?, occurred_at = ?,
       receipt_file = COALESCE(?, receipt_file), updated_at = ? WHERE id = ?`,
      [input.type, input.amount, input.accountId, f.toAccountId, f.categoryId, f.note, input.occurredAt, input.receiptFile ?? null, now(), id],
    );
  });
  notify('transactions');
}

async function insertAll(inputs: NewTransactionInput[], defaultSource: TransactionSource): Promise<number> {
  inputs.forEach(validate);
  if (inputs.length === 0) return 0;
  await db().transaction(async (tx) => {
    for (const input of inputs) await tx.run(INSERT_TX, insertTxParams(db().newId(), input, defaultSource));
  });
  notify('transactions');
  return inputs.length;
}

/** Banyak transaksi sekaligus (impor) dalam SATU transaksi SQLite: semua tersimpan atau tidak sama sekali. */
export function importTransactions(inputs: NewTransactionInput[]): Promise<number> {
  return insertAll(inputs, 'mutation');
}

/** Beberapa transaksi manual yang saling terkait (mis. transfer + biaya admin): atomik. */
export function createTransactions(inputs: NewTransactionInput[]): Promise<number> {
  return insertAll(inputs, 'manual');
}

/** Gabungkan struk ke transaksi yang sudah ada (mis. dari mutasi): tempel foto & rincian. */
export async function attachReceipt(id: string, receiptFile: string, extraNote: string): Promise<void> {
  await db().transaction(async (tx) => {
    const row = await mustFind<TransactionRow>(tx, 'SELECT * FROM transactions WHERE id = ?', id, 'Transaksi');
    const note = extraNote ? [row.note, extraNote].filter(Boolean).join(' · ').slice(0, 500) : row.note;
    await tx.run('UPDATE transactions SET receipt_file = ?, note = ?, updated_at = ? WHERE id = ?', [receiptFile, note, now(), id]);
  });
  notify('transactions');
}

/** Hapus permanen; mengembalikan nama file foto struk agar pemanggil bisa menghapusnya. */
export async function deleteTransaction(id: string): Promise<string | null> {
  const receipt = await db().transaction(async (tx) => {
    const row = await mustFind<TransactionRow>(tx, 'SELECT * FROM transactions WHERE id = ?', id, 'Transaksi');
    await tx.run('DELETE FROM transactions WHERE id = ?', [id]);
    return row.receipt_file;
  });
  notify('transactions');
  return receipt;
}

// =====================================================================
// Anggaran
// =====================================================================

export function observeBudgets(): Observable<Budget[]> {
  return live(['budgets'], () => db().all<BudgetRow>('SELECT id, category_id, amount FROM budgets')).pipe(map((rows) => rows.map(toBudget)));
}

/** Mengatur anggaran total (categoryId null) atau per kategori (upsert lewat indeks unik). */
export async function setBudget(categoryId: string | null, amount: number): Promise<void> {
  if (!isValidAmount(amount)) throw new ValidationError('Anggaran harus lebih dari Rp 0.');
  const t = now();
  await db().run(
    `INSERT INTO budgets (id, category_id, amount, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (IFNULL(category_id, '')) DO UPDATE SET amount = excluded.amount, updated_at = excluded.updated_at`,
    [db().newId(), categoryId, amount, t, t],
  );
  notify('budgets');
}

export async function removeBudget(categoryId: string | null): Promise<void> {
  await db().run("DELETE FROM budgets WHERE IFNULL(category_id, '') = IFNULL(?, '')", [categoryId]);
  notify('budgets');
}

// =====================================================================
// Tagihan
// =====================================================================

export function observeBills(): Observable<Bill[]> {
  return live(['bills'], () => db().all<BillRow>('SELECT * FROM bills ORDER BY due_day, created_at')).pipe(map((rows) => rows.map(toBill)));
}

export interface BillInput {
  name: string;
  amount: number;
  dueDay: number;
  accountId: string;
  categoryId: string;
  isActive: boolean;
}

function validateBill(input: BillInput): string {
  const name = requireName(input.name, 'tagihan');
  if (!isValidAmount(input.amount)) throw new ValidationError('Nominal tagihan harus lebih dari Rp 0.');
  if (!Number.isInteger(input.dueDay) || input.dueDay < 1 || input.dueDay > 31) throw new ValidationError('Tanggal jatuh tempo 1–31.');
  if (!input.accountId || !input.categoryId) throw new ValidationError('Pilih akun dan kategori.');
  return name;
}

export async function saveBill(id: string | null, input: BillInput): Promise<string> {
  const name = validateBill(input);
  const t = now();
  if (id) {
    await db().run('UPDATE bills SET name = ?, amount = ?, due_day = ?, account_id = ?, category_id = ?, is_active = ?, updated_at = ? WHERE id = ?', [
      name,
      input.amount,
      input.dueDay,
      input.accountId,
      input.categoryId,
      input.isActive,
      t,
      id,
    ]);
  } else {
    id = db().newId();
    await db().run(
      `INSERT INTO bills (id, name, amount, due_day, account_id, category_id, is_active, last_paid_month, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      [id, name, input.amount, input.dueDay, input.accountId, input.categoryId, input.isActive, t, t],
    );
  }
  notify('bills');
  return id;
}

export async function deleteBill(id: string): Promise<void> {
  await db().run('DELETE FROM bills WHERE id = ?', [id]);
  notify('bills');
}

/** Tandai lunas: catat pengeluaran + tandai bulan ini lunas, atomik dalam satu transaksi. */
export async function payBill(id: string, at: Date = new Date()): Promise<void> {
  await db().transaction(async (tx) => {
    const bill = await mustFind<BillRow>(tx, 'SELECT * FROM bills WHERE id = ?', id, 'Tagihan');
    await tx.run(
      INSERT_TX,
      insertTxParams(
        db().newId(),
        {
          type: 'expense',
          amount: bill.amount,
          accountId: bill.account_id,
          categoryId: bill.category_id,
          note: bill.name,
          occurredAt: at.getTime(),
          externalRef: `bill:${bill.id}:${monthKey(at)}`,
        },
        'manual',
      ),
    );
    await tx.run('UPDATE bills SET last_paid_month = ?, updated_at = ? WHERE id = ?', [monthKey(at), now(), id]);
  });
  notify('bills', 'transactions');
}

// =====================================================================
// Target tabungan
// =====================================================================

export function observeGoals(): Observable<Goal[]> {
  return live(['goals'], () => db().all<GoalRow>('SELECT * FROM goals WHERE archived_at IS NULL ORDER BY created_at')).pipe(map((rows) => rows.map(toGoal)));
}

export interface GoalInput {
  name: string;
  target: number;
  deadline: number | null;
  color: string;
}

export async function saveGoal(id: string | null, input: GoalInput): Promise<string> {
  const name = requireName(input.name, 'target');
  if (!isValidAmount(input.target)) throw new ValidationError('Target harus lebih dari Rp 0.');
  const t = now();
  if (id) {
    await db().run('UPDATE goals SET name = ?, target_amount = ?, deadline = ?, color = ?, updated_at = ? WHERE id = ?', [name, input.target, input.deadline, input.color, t, id]);
  } else {
    id = db().newId();
    await db().run(
      `INSERT INTO goals (id, name, target_amount, saved_amount, deadline, color, archived_at, created_at, updated_at)
       VALUES (?, ?, ?, 0, ?, ?, NULL, ?, ?)`,
      [id, name, input.target, input.deadline, input.color, t, t],
    );
  }
  notify('goals');
  return id;
}

/** Setor (positif) atau tarik (negatif). Saldo target tidak boleh negatif. */
export async function depositGoal(id: string, delta: number): Promise<void> {
  if (!Number.isSafeInteger(delta) || delta === 0) throw new ValidationError('Nominal tidak valid.');
  await db().transaction(async (tx) => {
    const goal = await mustFind<GoalRow>(tx, 'SELECT * FROM goals WHERE id = ?', id, 'Target');
    if (goal.saved_amount + delta < 0) throw new ValidationError('Penarikan melebihi dana terkumpul.');
    await tx.run('UPDATE goals SET saved_amount = saved_amount + ?, updated_at = ? WHERE id = ?', [delta, now(), id]);
  });
  notify('goals');
}

export async function archiveGoal(id: string): Promise<void> {
  await db().run('UPDATE goals SET archived_at = ?, updated_at = ? WHERE id = ?', [now(), now(), id]);
  notify('goals');
}

// =====================================================================
// Cadangan & pemulihan
// =====================================================================

export async function exportAllData(): Promise<Omit<BackupData, 'settings'>> {
  const d = db();
  const [a, c, t, b, bl, g] = await Promise.all([
    d.all<AccountRow>('SELECT * FROM accounts ORDER BY sort_order'),
    d.all<CategoryRow>('SELECT * FROM categories ORDER BY sort_order'),
    d.all<TransactionRow>('SELECT * FROM transactions ORDER BY occurred_at'),
    d.all<BudgetRow>('SELECT id, category_id, amount FROM budgets'),
    d.all<BillRow>('SELECT * FROM bills'),
    d.all<GoalRow>('SELECT * FROM goals WHERE archived_at IS NULL ORDER BY created_at'),
  ]);
  return {
    accounts: a.map(toAccount),
    categories: c.map(toCategory),
    transactions: t.map(toTransaction),
    budgets: b.map(toBudget),
    bills: bl.map(toBill),
    goals: g.map(toGoal),
  };
}

/**
 * Mengganti SELURUH data dengan isi cadangan dalam SATU transaksi: gagal di tengah = data lama utuh.
 * Id dipertahankan agar relasi antar-tabel (accountId, categoryId) tetap benar.
 */
export async function restoreAllData(data: Omit<BackupData, 'settings'>): Promise<void> {
  const t = now();
  await db().transaction(async (tx) => {
    for (const table of ['transactions', 'budgets', 'bills', 'goals', 'categories', 'accounts']) {
      await tx.run(`DELETE FROM ${table}`); // nama tabel konstanta, bukan input pengguna
    }
    for (const x of data.accounts) {
      await tx.run(
        `INSERT INTO accounts (id, name, kind, initial_balance, color, is_hidden_on_home, sort_order, archived_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [x.id, x.name, x.kind, x.initialBalance, x.color, x.isHiddenOnHome, x.sortOrder, x.isArchived ? t : null, t, t],
      );
    }
    for (const x of data.categories) {
      await tx.run(
        `INSERT INTO categories (id, name, type, icon, color, sort_order, archived_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [x.id, x.name, x.type, x.icon, x.color, x.sortOrder, x.isArchived ? t : null, t, t],
      );
    }
    for (const x of data.transactions) await tx.run(INSERT_TX, insertTxParams(x.id, x, x.source));
    for (const x of data.budgets) {
      await tx.run('INSERT INTO budgets (id, category_id, amount, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', [x.id, x.categoryId, x.amount, t, t]);
    }
    for (const x of data.bills) {
      await tx.run(
        `INSERT INTO bills (id, name, amount, due_day, account_id, category_id, is_active, last_paid_month, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [x.id, x.name, x.amount, x.dueDay, x.accountId, x.categoryId, x.isActive, x.lastPaidMonth, t, t],
      );
    }
    for (const [i, x] of data.goals.entries()) {
      await tx.run(
        `INSERT INTO goals (id, name, target_amount, saved_amount, deadline, color, archived_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
        [x.id, x.name, x.target, x.saved, x.deadline, x.color, t + i, t], // +i menjaga urutan tampilan
      );
    }
  });
  notify('accounts', 'categories', 'transactions', 'budgets', 'bills', 'goals');
}
