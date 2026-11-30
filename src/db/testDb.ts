/**
 * Database untuk TEST: SQLite sungguhan (node:sqlite, in-memory) di balik antarmuka yang sama
 * dengan aplikasi. Hanya diimpor oleh file *.test.ts; tidak pernah masuk bundle aplikasi.
 */
import { normalizeParams, type SqlDatabase, type SqlExecutor } from './types';

interface NodeStatement {
  run(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
  get(...params: unknown[]): unknown;
}
interface NodeDatabaseSync {
  exec(sql: string): void;
  prepare(sql: string): NodeStatement;
}

/**
 * ARUS_TEST_DB=sqljs menjalankan test yang sama di atas sql.js (mesin PWA);
 * bawaan: node:sqlite (setara expo-sqlite di iOS).
 */
export async function createTestDatabaseFor(): Promise<SqlDatabase> {
  if (process.env.ARUS_TEST_DB === 'sqljs') {
    const { createSqlJsDatabase } = jest.requireActual('./sqljs') as typeof import('./sqljs');
    const initSqlJs = jest.requireActual('sql.js') as (c?: object) => Promise<{ Database: new () => import('./sqljs').SqlJsDatabase }>;
    const SQL = await initSqlJs();
    let n = 0;
    return createSqlJsDatabase(new SQL.Database(), () => `id-${++n}`, () => undefined);
  }
  return createTestDatabase();
}

export function createTestDatabase(): SqlDatabase {
  const { DatabaseSync } = jest.requireActual('node:sqlite') as { DatabaseSync: new (path: string) => NodeDatabaseSync };
  const conn = new DatabaseSync(':memory:');
  let counter = 0;
  // node:sqlite mengembalikan objek ber-prototype null; salin agar toEqual() di test berfungsi wajar.
  const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;

  const exec: SqlExecutor = {
    exec: async (sql) => conn.exec(sql),
    run: async (sql, params) => {
      conn.prepare(sql).run(...normalizeParams(params));
    },
    all: async <T>(sql: string, params?: Parameters<SqlExecutor['all']>[1]) => conn.prepare(sql).all(...normalizeParams(params)).map((r) => plain<T>(r)),
    first: async <T>(sql: string, params?: Parameters<SqlExecutor['first']>[1]) => {
      const row = conn.prepare(sql).get(...normalizeParams(params));
      return row ? plain<T>(row) : null;
    },
  };

  // Transaksi diserialkan seperti withExclusiveTransactionAsync di aplikasi.
  let queue: Promise<unknown> = Promise.resolve();
  return {
    ...exec,
    newId: () => `id-${++counter}`,
    transaction: <T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> => {
      const next = queue.then(async () => {
        conn.exec('BEGIN IMMEDIATE');
        try {
          const result = await fn(exec);
          conn.exec('COMMIT');
          return result;
        } catch (error) {
          conn.exec('ROLLBACK');
          throw error;
        }
      });
      queue = next.catch(() => undefined);
      return next;
    },
  };
}
