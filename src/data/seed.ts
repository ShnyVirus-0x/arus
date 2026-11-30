import { db, notify } from '@/db';
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from '@/features/categories/defaults';

import { kvSet } from './repositories';

const SEED_KEY = 'seed_version';
const SEED_VERSION = 1;

let running: Promise<void> | null = null;

/**
 * Mengisi akun & kategori bawaan SEKALI saat aplikasi pertama dibuka.
 * Penanda seed ditulis di transaksi yang sama dengan datanya, jadi tidak mungkin
 * terjadi "data sudah masuk tapi penanda belum" (atau sebaliknya) bila aplikasi tertutup di tengah.
 */
export function ensureSeeded(): Promise<void> {
  running ??= db()
    .transaction(async (tx) => {
      const row = await tx.first<{ value: string }>('SELECT value FROM kv WHERE key = ?', [SEED_KEY]);
      if (row && Number(JSON.parse(row.value)) >= SEED_VERSION) return false;

      const t = Date.now();
      for (const [i, a] of DEFAULT_ACCOUNTS.entries()) {
        await tx.run(
          `INSERT INTO accounts (id, name, kind, initial_balance, color, is_hidden_on_home, sort_order, archived_at, created_at, updated_at)
           VALUES (?, ?, ?, 0, ?, ?, ?, NULL, ?, ?)`,
          [db().newId(), a.name, a.kind, a.color, a.isHiddenOnHome, i, t, t],
        );
      }
      for (const [i, c] of DEFAULT_CATEGORIES.entries()) {
        await tx.run(
          `INSERT INTO categories (id, name, type, icon, color, sort_order, archived_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
          [db().newId(), c.name, c.type, c.icon, c.color, i, t, t],
        );
      }
      await kvSet(SEED_KEY, SEED_VERSION, tx);
      return true;
    })
    .then((seeded) => {
      if (seeded) notify('accounts', 'categories');
    })
    .catch((error) => {
      running = null; // izinkan percobaan ulang
      throw error;
    });
  return running;
}
