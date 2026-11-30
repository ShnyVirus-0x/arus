import { normalizeParams, type BindValue, type SqlDatabase, type SqlExecutor } from './types';

/** Bagian minimal API sql.js yang dipakai (sql.js tidak menyediakan tipe TS). */
export interface SqlJsStatement {
  bind(params: (string | number | null)[]): boolean;
  step(): boolean;
  getAsObject(): Record<string, unknown>;
  free(): boolean;
}
export interface SqlJsDatabase {
  exec(sql: string): unknown;
  run(sql: string, params?: (string | number | null)[]): unknown;
  prepare(sql: string): SqlJsStatement;
  export(): Uint8Array;
  getRowsModified(): number;
}

/**
 * Adapter SqlDatabase di atas sql.js (SQLite WebAssembly, dipakai di PWA).
 * `onWrite` dipanggil setelah setiap penulisan yang SUDAH final (di luar transaksi atau
 * setelah COMMIT), agar lapisan penyimpanan menulis database ke IndexedDB.
 */
export function createSqlJsDatabase(conn: SqlJsDatabase, newId: () => string, onWrite: () => void): SqlDatabase {
  let inTransaction = false;
  const written = () => {
    if (!inTransaction) onWrite();
  };

  const query = <T>(sql: string, params?: BindValue[]): T[] => {
    const stmt = conn.prepare(sql);
    try {
      stmt.bind(normalizeParams(params));
      const rows: T[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject() as T);
      return rows;
    } finally {
      stmt.free();
    }
  };

  const exec: SqlExecutor = {
    exec: async (sql) => {
      conn.exec(sql);
      written();
    },
    run: async (sql, params) => {
      conn.run(sql, normalizeParams(params));
      written();
    },
    all: async (sql, params) => query(sql, params),
    first: async (sql, params) => query<never>(sql, params)[0] ?? null,
  };

  // Transaksi diserialkan: satu koneksi, jadi transaksi kedua menunggu yang pertama selesai.
  let queue: Promise<unknown> = Promise.resolve();
  return {
    ...exec,
    newId,
    transaction: <T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> => {
      const next = queue.then(async () => {
        conn.exec('BEGIN IMMEDIATE');
        inTransaction = true;
        try {
          const result = await fn(exec);
          conn.exec('COMMIT');
          inTransaction = false;
          onWrite();
          return result;
        } catch (error) {
          conn.exec('ROLLBACK');
          inTransaction = false;
          throw error;
        }
      });
      queue = next.catch(() => undefined);
      return next;
    },
  };
}
