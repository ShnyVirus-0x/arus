import type { Account, Bill, Budget, Category, Goal, Settings, Transaction } from '@/domain/types';

/**
 * Format file cadangan Arus (JSON). Versi format terpisah dari versi skema DB
 * agar file lama tetap bisa dipulihkan setelah skema berubah.
 */
export const BACKUP_FORMAT = 'arus-backup';
export const BACKUP_VERSION = 1;

export interface BackupData {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  bills: Bill[];
  goals: Goal[];
  settings: Settings;
}

export interface BackupFile extends BackupData {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
}

export function createBackup(data: BackupData, now: Date = new Date()): BackupFile {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), ...data };
}

export class BackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupError';
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const isStrOrNull = (v: unknown) => v === null || isStr(v);

function check(cond: boolean, message: string): asserts cond {
  if (!cond) throw new BackupError(message);
}

function arrayOf<T>(value: unknown, name: string, validate: (item: Record<string, unknown>, i: number) => void): T[] {
  check(Array.isArray(value), `Bagian "${name}" tidak ditemukan.`);
  value.forEach((item, i) => {
    check(isObj(item) && isStr(item.id) && item.id.length > 0, `${name}[${i}] tidak valid.`);
    validate(item, i);
  });
  return value as T[];
}

/**
 * Validasi ketat file cadangan SEBELUM menyentuh database.
 * File dari luar dianggap tidak tepercaya: tipe, enum, dan relasi antar-id diperiksa.
 */
export function parseBackup(json: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new BackupError('File bukan JSON yang valid.');
  }
  check(isObj(raw) && raw.format === BACKUP_FORMAT, 'Ini bukan file cadangan Arus.');
  check(isInt(raw.version) && raw.version <= BACKUP_VERSION, 'Versi file cadangan lebih baru dari aplikasi. Perbarui aplikasi dulu.');

  const accounts = arrayOf<Account>(raw.accounts, 'accounts', (a, i) =>
    check(isStr(a.name) && ['bank', 'ewallet', 'cash'].includes(a.kind as string) && isInt(a.initialBalance), `accounts[${i}] tidak valid.`),
  );
  const categories = arrayOf<Category>(raw.categories, 'categories', (c, i) =>
    check(isStr(c.name) && ['expense', 'income'].includes(c.type as string) && isStr(c.icon), `categories[${i}] tidak valid.`),
  );
  const accountIds = new Set(accounts.map((a) => a.id));
  const categoryIds = new Set(categories.map((c) => c.id));

  const transactions = arrayOf<Transaction>(raw.transactions, 'transactions', (t, i) => {
    check(['expense', 'income', 'transfer'].includes(t.type as string), `transactions[${i}]: jenis tidak valid.`);
    check(isInt(t.amount) && (t.amount as number) > 0, `transactions[${i}]: nominal tidak valid.`);
    check(isInt(t.occurredAt), `transactions[${i}]: tanggal tidak valid.`);
    check(isStr(t.accountId) && accountIds.has(t.accountId), `transactions[${i}]: akun tidak dikenal.`);
    check(t.toAccountId === null || (isStr(t.toAccountId) && accountIds.has(t.toAccountId)), `transactions[${i}]: akun tujuan tidak dikenal.`);
    check(t.categoryId === null || (isStr(t.categoryId) && categoryIds.has(t.categoryId)), `transactions[${i}]: kategori tidak dikenal.`);
    check(isStr(t.note) && isStrOrNull(t.externalRef ?? null) && isStrOrNull(t.receiptFile ?? null), `transactions[${i}] tidak valid.`);
  });
  const budgets = arrayOf<Budget>(raw.budgets, 'budgets', (b, i) =>
    check(isInt(b.amount) && (b.categoryId === null || categoryIds.has(b.categoryId as string)), `budgets[${i}] tidak valid.`),
  );
  const bills = arrayOf<Bill>(raw.bills ?? [], 'bills', (b, i) =>
    check(
      isStr(b.name) && isInt(b.amount) && isInt(b.dueDay) && accountIds.has(b.accountId as string) && categoryIds.has(b.categoryId as string),
      `bills[${i}] tidak valid.`,
    ),
  );
  const goals = arrayOf<Goal>(raw.goals ?? [], 'goals', (g, i) =>
    check(isStr(g.name) && isInt(g.target) && isInt(g.saved) && (g.deadline === null || isInt(g.deadline)), `goals[${i}] tidak valid.`),
  );
  check(isObj(raw.settings), 'Pengaturan tidak ditemukan.');

  return {
    format: BACKUP_FORMAT,
    version: raw.version,
    exportedAt: isStr(raw.exportedAt) ? raw.exportedAt : '',
    accounts,
    categories,
    transactions: transactions.map((t) => ({ ...t, externalRef: t.externalRef ?? null, receiptFile: t.receiptFile ?? null })),
    budgets,
    bills,
    goals,
    settings: raw.settings as unknown as Settings,
  };
}
