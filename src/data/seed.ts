import { database } from '@/db';
import type { AccountModel, CategoryModel } from '@/db/models';
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from '@/features/categories/defaults';

const SEED_KEY = 'seed_version';
const SEED_VERSION = 1;

let running: Promise<void> | null = null;

/**
 * Mengisi akun & kategori bawaan SEKALI saat aplikasi pertama dibuka.
 * Idempoten: aman dipanggil berkali-kali (mis. saat hot reload), tidak membuat duplikat.
 */
export function ensureSeeded(): Promise<void> {
  running ??= (async () => {
    const done = await database.localStorage.get<number>(SEED_KEY);
    if (done && done >= SEED_VERSION) return;

    await database.write(async () => {
      const accounts = database.get<AccountModel>('accounts');
      const categories = database.get<CategoryModel>('categories');

      const ops = [
        ...DEFAULT_ACCOUNTS.map((a, i) =>
          accounts.prepareCreate((r) => {
            r.name = a.name;
            r.kind = a.kind;
            r.initialBalance = 0;
            r.color = a.color;
            r.isHiddenOnHome = a.isHiddenOnHome;
            r.sortOrder = i;
            r.archivedAt = null;
          }),
        ),
        ...DEFAULT_CATEGORIES.map((c, i) =>
          categories.prepareCreate((r) => {
            r.name = c.name;
            r.type = c.type;
            r.icon = c.icon;
            r.color = c.color;
            r.sortOrder = i;
            r.archivedAt = null;
          }),
        ),
      ];
      // Satu batch = satu transaksi SQLite: semua berhasil atau tidak sama sekali.
      await database.batch(ops);
    });

    await database.localStorage.set(SEED_KEY, SEED_VERSION);
  })().catch((error) => {
    running = null; // izinkan percobaan ulang
    throw error;
  });
  return running;
}
