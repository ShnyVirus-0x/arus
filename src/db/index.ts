import { Database } from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';

import { migrations } from './migrations';
import { modelClasses } from './models';
import { schema } from './schema';

const adapter = new SQLiteAdapter({
  schema,
  migrations,
  dbName: 'arus',
  // JSI: query sinkron langsung ke SQLite tanpa jembatan async, jauh lebih cepat di iOS.
  jsi: true,
  onSetUpError: (error) => {
    // Gagal membuka/migrasi database. Jangan hapus data otomatis: data keuangan
    // lebih berharga daripada aplikasi yang langsung jalan. Tampilkan error ke pengguna.
    console.error('[db] setup gagal', error);
  },
});

export const database = new Database({ adapter, modelClasses });
