import type { SqlDatabase } from './types';

/**
 * Migrasi skema berurutan. Indeks i = langkah menuju versi i+1 (disimpan di PRAGMA user_version).
 *
 * ATURAN: langkah yang sudah dirilis TIDAK BOLEH diubah. Perubahan skema = tambah langkah baru
 * di akhir array. Uang = INTEGER rupiah, waktu = INTEGER epoch ms, boolean = INTEGER 0/1.
 */
export const MIGRATIONS: readonly string[] = [
  // v1: skema awal
  `
  CREATE TABLE accounts (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('bank', 'ewallet', 'cash')),
    initial_balance INTEGER NOT NULL DEFAULT 0,
    color TEXT NOT NULL,
    is_hidden_on_home INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    archived_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE categories (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
    icon TEXT NOT NULL,
    color TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    archived_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE transactions (
    id TEXT PRIMARY KEY NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('expense', 'income', 'transfer')),
    amount INTEGER NOT NULL CHECK (amount > 0),
    account_id TEXT NOT NULL,
    to_account_id TEXT,
    category_id TEXT,
    note TEXT NOT NULL DEFAULT '',
    occurred_at INTEGER NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('manual', 'receipt', 'mutation', 'ewallet')),
    external_ref TEXT,
    receipt_file TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    CHECK ((type = 'transfer') = (to_account_id IS NOT NULL)),
    CHECK ((type = 'transfer') = (category_id IS NULL))
  );
  CREATE INDEX transactions_occurred_at ON transactions (occurred_at);
  CREATE INDEX transactions_account ON transactions (account_id);
  CREATE INDEX transactions_to_account ON transactions (to_account_id);
  CREATE INDEX transactions_external_ref ON transactions (external_ref);

  CREATE TABLE budgets (
    id TEXT PRIMARY KEY NOT NULL,
    category_id TEXT,
    amount INTEGER NOT NULL CHECK (amount > 0),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  -- Satu anggaran per kategori, dan hanya satu anggaran total (category_id NULL).
  CREATE UNIQUE INDEX budgets_category ON budgets (IFNULL(category_id, ''));

  CREATE TABLE bills (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    due_day INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
    account_id TEXT NOT NULL,
    category_id TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    last_paid_month TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE goals (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    target_amount INTEGER NOT NULL CHECK (target_amount > 0),
    saved_amount INTEGER NOT NULL DEFAULT 0 CHECK (saved_amount >= 0),
    deadline INTEGER,
    color TEXT NOT NULL,
    archived_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE kv (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

/**
 * Menjalankan migrasi yang belum diterapkan. Setiap langkah atomik: skema dan
 * user_version berubah bersama, atau tidak sama sekali.
 */
export async function migrate(database: SqlDatabase): Promise<number> {
  const row = await database.first<{ user_version: number }>('PRAGMA user_version');
  const from = row?.user_version ?? 0;
  if (from > MIGRATIONS.length) {
    throw new Error(`Database versi ${from} lebih baru dari aplikasi (${MIGRATIONS.length}). Perbarui aplikasi.`);
  }
  for (let v = from; v < MIGRATIONS.length; v++) {
    await database.transaction(async (tx) => {
      await tx.exec(MIGRATIONS[v]);
      await tx.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
  return MIGRATIONS.length - from;
}
