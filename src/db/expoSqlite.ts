import { randomUUID } from 'expo-crypto';
import * as SQLite from 'expo-sqlite';

import { normalizeParams, type SqlDatabase, type SqlExecutor } from './types';

function wrap(conn: SQLite.SQLiteDatabase): SqlExecutor {
  return {
    exec: (sql) => conn.execAsync(sql),
    run: async (sql, params) => {
      await conn.runAsync(sql, normalizeParams(params));
    },
    all: (sql, params) => conn.getAllAsync(sql, normalizeParams(params)),
    first: (sql, params) => conn.getFirstAsync(sql, normalizeParams(params)),
  };
}

/** Membuka database aplikasi (file di folder dokumen aplikasi, ikut cadangan iCloud perangkat). */
export async function openAppDatabase(): Promise<SqlDatabase> {
  const conn = await SQLite.openDatabaseAsync('arus.db');
  // WAL: baca & tulis tidak saling mengunci, lebih tahan crash.
  await conn.execAsync('PRAGMA journal_mode = WAL;');
  return {
    ...wrap(conn),
    newId: () => randomUUID(),
    transaction: async <T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> => {
      let result: T | undefined;
      // Eksklusif: query lain tidak bisa menyelinap di tengah transaksi.
      await conn.withExclusiveTransactionAsync(async (txn) => {
        result = await fn(wrap(txn));
      });
      return result as T;
    },
  };
}
