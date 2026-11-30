import { db, notify } from '@/db';
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from '@/features/categories/defaults';

import { kvSet } from './repositories';

const SEED_KEY = 'seed_version';
const SEED_VERSION = 2;

let running: Promise<void> | null = null;

/**
 * Mengisi akun & kategori bawaan SEKALI saat aplikasi pertama dibuka, lalu menambahkan
 * kategori bawaan baru saat versi seed naik (tanpa menduplikasi atau menghidupkan yang diarsipkan).
 * Penanda seed ditulis di transaksi yang sama dengan datanya, jadi tidak mungkin
 * terjadi "data sudah masuk tapi penanda belum" (atau sebaliknya) bila aplikasi tertutup di tengah.
 */
export function ensureSeeded(): Promise<void> {
  running ??= db()
    .transaction(async (tx) => {
      const row = await tx.first<{ value: string }>('SELECT value FROM kv WHERE key = ?', [SEED_KEY]);
      const current = row ? Number(JSON.parse(row.value)) || 0 : 0;
      if (current >= SEED_VERSION) return false;

      const t = Date.now();
      if (current === 0) {
        // Instalasi baru: semua akun & kategori bawaan.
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
      } else {
        // Upgrade: hanya kategori baru. Lewati bila nama yang sama sudah ada (termasuk yang
        // diarsipkan), supaya kategori yang sengaja diarsipkan pengguna tidak muncul lagi.
        for (const c of DEFAULT_CATEGORIES.filter((d) => (d.since ?? 1) > current)) {
          const exists = await tx.first('SELECT 1 FROM categories WHERE type = ? AND LOWER(name) = LOWER(?)', [c.type, c.name]);
          if (exists) continue;
          const max = await tx.first<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM categories');
          await tx.run(
            `INSERT INTO categories (id, name, type, icon, color, sort_order, archived_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
            [db().newId(), c.name, c.type, c.icon, c.color, (max?.m ?? 0) + 1, t, t],
          );
        }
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
