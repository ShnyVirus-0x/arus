import { filter, from, map, startWith, Subject, switchMap, type Observable } from 'rxjs';

import type { SqlDatabase } from './types';

export type Table = 'accounts' | 'categories' | 'transactions' | 'budgets' | 'bills' | 'goals' | 'kv';

let current: SqlDatabase | null = null;

/** Dipasang sekali saat startup (aplikasi) atau di beforeAll (test). */
export function setDatabase(db: SqlDatabase): void {
  current = db;
}

export function db(): SqlDatabase {
  if (!current) throw new Error('Database belum dibuka. Panggil setDatabase() saat startup.');
  return current;
}

// ---------- reaktivitas ----------
// Semua penulisan melewati repository, yang memanggil notify(). Query "live" dijalankan
// ulang hanya bila tabel yang dibacanya berubah.
const changes = new Subject<ReadonlySet<Table>>();

export function notify(...tables: Table[]): void {
  changes.next(new Set(tables));
}

export function live<T>(tables: Table[], load: () => Promise<T>): Observable<T> {
  return changes.pipe(
    filter((changed) => tables.some((t) => changed.has(t))),
    map(() => undefined),
    startWith(undefined),
    // switchMap: bila data berubah lagi sebelum query lama selesai, hasil lama dibuang.
    switchMap(() => from(load())),
  );
}
