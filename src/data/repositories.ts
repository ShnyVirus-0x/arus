import { Q, type Model } from '@nozbe/watermelondb';
import { map, type Observable } from 'rxjs';

import { database } from '@/db';
import { AccountModel, BillModel, BudgetModel, CategoryModel, GoalModel, TransactionModel } from '@/db/models';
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

import { toAccount, toBill, toBudget, toCategory, toGoal, toTransaction } from './mappers';

/*
 * Satu-satunya tempat yang berbicara dengan WatermelonDB.
 * Jika database diganti (mis. expo-sqlite + Drizzle), cukup file ini dan src/db yang berubah.
 */

const accounts = () => database.get<AccountModel>('accounts');
const categories = () => database.get<CategoryModel>('categories');
const transactions = () => database.get<TransactionModel>('transactions');
const budgets = () => database.get<BudgetModel>('budgets');
const bills = () => database.get<BillModel>('bills');
const goals = () => database.get<GoalModel>('goals');

const TX_COLUMNS = ['type', 'amount', 'account_id', 'to_account_id', 'category_id', 'note', 'occurred_at', 'receipt_file'];

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

function requireName(name: string, what: string, max = 40): string {
  const trimmed = name.trim();
  if (!trimmed) throw new ValidationError(`Nama ${what} wajib diisi.`);
  if (trimmed.length > max) throw new ValidationError(`Nama ${what} maksimal ${max} karakter.`);
  return trimmed;
}

// =====================================================================
// Akun
// =====================================================================

/** Termasuk yang diarsipkan (untuk lookup riwayat). Pilihan di UI memfilter `isArchived`. */
export function observeAccounts(): Observable<Account[]> {
  return accounts()
    .query(Q.sortBy('sort_order', Q.asc))
    .observeWithColumns(['name', 'kind', 'initial_balance', 'is_hidden_on_home', 'sort_order', 'color', 'archived_at'])
    .pipe(map((rows) => rows.map(toAccount)));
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
  return database.write(async () => {
    const count = await accounts().query().fetchCount();
    const r = await accounts().create((a) => {
      a.name = name;
      a.kind = input.kind;
      a.color = input.color;
      a.isHiddenOnHome = input.isHiddenOnHome;
      a.initialBalance = initial;
      a.sortOrder = count;
      a.archivedAt = null;
    });
    return r.id;
  });
}

export async function updateAccount(id: string, input: Omit<AccountInput, 'initialBalance'>): Promise<void> {
  const name = requireName(input.name, 'akun');
  await database.write(async () => {
    const a = await accounts().find(id);
    await a.update((r) => {
      r.name = name;
      r.kind = input.kind;
      r.color = input.color;
      r.isHiddenOnHome = input.isHiddenOnHome;
    });
  });
}

export async function setAccountArchived(id: string, archived: boolean): Promise<void> {
  await database.write(async () => {
    const a = await accounts().find(id);
    await a.update((r) => {
      r.archivedAt = archived ? Date.now() : null;
    });
  });
}

/**
 * "Cocokkan saldo": saldo awal disesuaikan sehingga saldo terhitung = saldo asli.
 * Riwayat transaksi tidak diubah.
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

// =====================================================================
// Kategori
// =====================================================================

export function observeCategories(): Observable<Category[]> {
  return categories()
    .query(Q.sortBy('sort_order', Q.asc))
    .observeWithColumns(['name', 'icon', 'color', 'sort_order', 'archived_at'])
    .pipe(map((rows) => rows.map(toCategory)));
}

export interface CategoryInput {
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
}

export async function createCategory(input: CategoryInput): Promise<string> {
  const name = requireName(input.name, 'kategori', 24);
  return database.write(async () => {
    const count = await categories().query().fetchCount();
    const r = await categories().create((c) => {
      c.name = name;
      c.type = input.type;
      c.icon = input.icon;
      c.color = input.color;
      c.sortOrder = count;
      c.archivedAt = null;
    });
    return r.id;
  });
}

export async function updateCategory(id: string, input: Omit<CategoryInput, 'type'>): Promise<void> {
  const name = requireName(input.name, 'kategori', 24);
  await database.write(async () => {
    const c = await categories().find(id);
    await c.update((r) => {
      r.name = name;
      r.icon = input.icon;
      r.color = input.color;
    });
  });
}

export async function setCategoryArchived(id: string, archived: boolean): Promise<void> {
  await database.write(async () => {
    const c = await categories().find(id);
    await c.update((r) => {
      r.archivedAt = archived ? Date.now() : null;
    });
  });
}

// =====================================================================
// Transaksi
// =====================================================================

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

export async function getTransaction(id: string): Promise<Transaction | null> {
  try {
    return toTransaction(await transactions().find(id));
  } catch {
    return null;
  }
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

function applyTx(t: TransactionModel, input: NewTransactionInput): void {
  t.type = input.type;
  t.amount = input.amount;
  t.accountId = input.accountId;
  t.toAccountId = input.type === 'transfer' ? (input.toAccountId ?? null) : null;
  t.categoryId = input.type === 'transfer' ? null : (input.categoryId ?? null);
  t.note = (input.note ?? '').trim();
  t.occurredAt = input.occurredAt;
}

export async function createTransaction(input: NewTransactionInput): Promise<string> {
  validate(input);
  return database.write(async () => {
    const record = await transactions().create((t) => {
      applyTx(t, input);
      t.source = input.source ?? 'manual';
      t.externalRef = input.externalRef ?? null;
      t.receiptFile = input.receiptFile ?? null;
    });
    return record.id;
  });
}

/** Edit transaksi; sumber & referensi impor tidak berubah. */
export async function updateTransaction(id: string, input: NewTransactionInput): Promise<void> {
  validate(input);
  await database.write(async () => {
    const record = await transactions().find(id);
    await record.update((t) => {
      applyTx(t, input);
      if (input.receiptFile !== undefined) t.receiptFile = input.receiptFile;
    });
  });
}

/** Banyak transaksi sekaligus (impor) dalam SATU transaksi SQLite: semua tersimpan atau tidak sama sekali. */
export async function importTransactions(inputs: NewTransactionInput[]): Promise<number> {
  inputs.forEach(validate);
  if (inputs.length === 0) return 0;
  await database.write(async () => {
    await database.batch(
      inputs.map((input) =>
        transactions().prepareCreate((t) => {
          applyTx(t, input);
          t.source = input.source ?? 'mutation';
          t.externalRef = input.externalRef ?? null;
          t.receiptFile = input.receiptFile ?? null;
        }),
      ),
    );
  });
  return inputs.length;
}

/** Gabungkan struk ke transaksi yang sudah ada (mis. dari mutasi): tempel foto & rincian. */
export async function attachReceipt(id: string, receiptFile: string, extraNote: string): Promise<void> {
  await database.write(async () => {
    const record = await transactions().find(id);
    await record.update((t) => {
      t.receiptFile = receiptFile;
      if (extraNote) t.note = [t.note, extraNote].filter(Boolean).join(' · ').slice(0, 500);
    });
  });
}

export async function deleteTransaction(id: string): Promise<string | null> {
  return database.write(async () => {
    const record = await transactions().find(id);
    const receipt = record.receiptFile ?? null;
    // Hapus permanen. (Sinkronisasi tidak dipakai, jadi markAsDeleted tidak perlu.)
    await record.destroyPermanently();
    return receipt; // pemanggil menghapus file fotonya
  });
}

// =====================================================================
// Anggaran
// =====================================================================

export function observeBudgets(): Observable<Budget[]> {
  return budgets()
    .query()
    .observeWithColumns(['amount', 'category_id'])
    .pipe(map((rows) => rows.map(toBudget)));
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

export async function removeBudget(categoryId: string | null): Promise<void> {
  await database.write(async () => {
    const rows = await budgets().query(Q.where('category_id', categoryId)).fetch();
    await database.batch(rows.map((r) => r.prepareDestroyPermanently()));
  });
}

// =====================================================================
// Tagihan
// =====================================================================

export function observeBills(): Observable<Bill[]> {
  return bills()
    .query(Q.sortBy('due_day', Q.asc))
    .observeWithColumns(['name', 'amount', 'due_day', 'account_id', 'category_id', 'is_active', 'last_paid_month'])
    .pipe(map((rows) => rows.map(toBill)));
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
  return database.write(async () => {
    const apply = (b: BillModel) => {
      b.name = name;
      b.amount = input.amount;
      b.dueDay = input.dueDay;
      b.accountId = input.accountId;
      b.categoryId = input.categoryId;
      b.isActive = input.isActive;
    };
    if (id) {
      const b = await bills().find(id);
      await b.update(apply);
      return id;
    }
    const created = await bills().create((b) => {
      apply(b);
      b.lastPaidMonth = null;
    });
    return created.id;
  });
}

export async function deleteBill(id: string): Promise<void> {
  await database.write(async () => {
    await (await bills().find(id)).destroyPermanently();
  });
}

/** Tandai lunas: catat pengeluaran + tandai bulan ini lunas, atomik dalam satu batch. */
export async function payBill(id: string, now: Date = new Date()): Promise<void> {
  await database.write(async () => {
    const bill = await bills().find(id);
    const ops: Model[] = [
      transactions().prepareCreate((t) => {
        t.type = 'expense';
        t.amount = bill.amount;
        t.accountId = bill.accountId;
        t.toAccountId = null;
        t.categoryId = bill.categoryId;
        t.note = bill.name;
        t.occurredAt = now.getTime();
        t.source = 'manual';
        t.externalRef = `bill:${bill.id}:${monthKey(now)}`;
        t.receiptFile = null;
      }),
      bill.prepareUpdate((b) => {
        b.lastPaidMonth = monthKey(now);
      }),
    ];
    await database.batch(ops);
  });
}

// =====================================================================
// Target tabungan
// =====================================================================

export function observeGoals(): Observable<Goal[]> {
  return goals()
    .query(Q.where('archived_at', null), Q.sortBy('created_at', Q.asc))
    .observeWithColumns(['name', 'target_amount', 'saved_amount', 'deadline', 'color'])
    .pipe(map((rows) => rows.map(toGoal)));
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
  return database.write(async () => {
    const apply = (g: GoalModel) => {
      g.name = name;
      g.targetAmount = input.target;
      g.deadline = input.deadline;
      g.color = input.color;
    };
    if (id) {
      await (await goals().find(id)).update(apply);
      return id;
    }
    const created = await goals().create((g) => {
      apply(g);
      g.savedAmount = 0;
      g.archivedAt = null;
    });
    return created.id;
  });
}

/** Setor (positif) atau tarik (negatif). Saldo target tidak boleh negatif. */
export async function depositGoal(id: string, delta: number): Promise<void> {
  if (!Number.isSafeInteger(delta) || delta === 0) throw new ValidationError('Nominal tidak valid.');
  await database.write(async () => {
    const g = await goals().find(id);
    const next = g.savedAmount + delta;
    if (next < 0) throw new ValidationError('Penarikan melebihi dana terkumpul.');
    await g.update((r) => {
      r.savedAmount = next;
    });
  });
}

export async function archiveGoal(id: string): Promise<void> {
  await database.write(async () => {
    await (await goals().find(id)).update((g) => {
      g.archivedAt = Date.now();
    });
  });
}

// =====================================================================
// Cadangan & pemulihan
// =====================================================================

export async function exportAllData(): Promise<Omit<BackupData, 'settings'>> {
  const [a, c, t, b, bl, g] = await Promise.all([
    accounts().query().fetch(),
    categories().query().fetch(),
    transactions().query().fetch(),
    budgets().query().fetch(),
    bills().query().fetch(),
    goals().query(Q.where('archived_at', null)).fetch(),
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
 * Mengganti SELURUH data dengan isi cadangan, dalam SATU batch atomik (gagal = data lama utuh).
 * Per tabel: id yang ada di cadangan → diperbarui/dibuat dengan id yang sama (relasi tetap utuh),
 * id yang tidak ada di cadangan → dihapus.
 */
export async function restoreAllData(data: Omit<BackupData, 'settings'>): Promise<void> {
  const now = Date.now();

  async function plan<M extends Model, T extends { id: string }>(
    collection: () => { query: () => { fetch: () => Promise<M[]> }; prepareCreate: (fn: (r: M) => void) => M },
    items: T[],
    apply: (r: M, x: T) => void,
  ): Promise<Model[]> {
    const existing = new Map((await collection().query().fetch()).map((r) => [r.id, r]));
    const keep = new Set(items.map((x) => x.id));
    const ops: Model[] = [];
    for (const [id, r] of existing) if (!keep.has(id)) ops.push(r.prepareDestroyPermanently());
    for (const x of items) {
      const found = existing.get(x.id);
      ops.push(
        found
          ? found.prepareUpdate((r) => apply(r as M, x))
          : collection().prepareCreate((r) => {
              (r._raw as { id: string }).id = x.id;
              apply(r, x);
            }),
      );
    }
    return ops;
  }

  await database.write(async () => {
    const ops = (
      await Promise.all([
        plan(accounts, data.accounts, (r, x) => {
          r.name = x.name;
          r.kind = x.kind;
          r.initialBalance = x.initialBalance;
          r.color = x.color;
          r.isHiddenOnHome = x.isHiddenOnHome;
          r.sortOrder = x.sortOrder;
          r.archivedAt = x.isArchived ? (r.archivedAt ?? now) : null;
        }),
        plan(categories, data.categories, (r, x) => {
          r.name = x.name;
          r.type = x.type;
          r.icon = x.icon;
          r.color = x.color;
          r.sortOrder = x.sortOrder;
          r.archivedAt = x.isArchived ? (r.archivedAt ?? now) : null;
        }),
        plan(transactions, data.transactions, (r, x) => {
          applyTx(r, x);
          r.source = x.source;
          r.externalRef = x.externalRef;
          r.receiptFile = x.receiptFile;
        }),
        plan(budgets, data.budgets, (r, x) => {
          r.categoryId = x.categoryId;
          r.amount = x.amount;
        }),
        plan(bills, data.bills, (r, x) => {
          r.name = x.name;
          r.amount = x.amount;
          r.dueDay = x.dueDay;
          r.accountId = x.accountId;
          r.categoryId = x.categoryId;
          r.isActive = x.isActive;
          r.lastPaidMonth = x.lastPaidMonth;
        }),
        plan(goals, data.goals, (r, x) => {
          r.name = x.name;
          r.targetAmount = x.target;
          r.savedAmount = x.saved;
          r.deadline = x.deadline;
          r.color = x.color;
          r.archivedAt = null;
        }),
      ])
    ).flat();
    await database.batch(ops);
  });
}
