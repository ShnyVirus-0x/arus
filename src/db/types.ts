/**
 * Antarmuka database minimal yang dipakai repository.
 * Implementasi: expo-sqlite di aplikasi (expoSqlite.ts) dan node:sqlite di test (testDb.ts),
 * sehingga SQL yang sama diuji pada mesin SQLite sungguhan.
 */
export type BindValue = string | number | null | boolean;

export interface SqlExecutor {
  /** Beberapa pernyataan SQL sekaligus, tanpa parameter (DDL/migrasi). */
  exec(sql: string): Promise<void>;
  run(sql: string, params?: BindValue[]): Promise<void>;
  all<T>(sql: string, params?: BindValue[]): Promise<T[]>;
  first<T>(sql: string, params?: BindValue[]): Promise<T | null>;
}

export interface SqlDatabase extends SqlExecutor {
  /** Transaksi eksklusif: semua berhasil, atau semua dibatalkan. */
  transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T>;
  newId(): string;
}

/** SQLite tidak punya boolean; simpan sebagai 0/1. */
export const normalizeParams = (params: BindValue[] = []): (string | number | null)[] =>
  params.map((p) => (typeof p === 'boolean' ? (p ? 1 : 0) : p));
