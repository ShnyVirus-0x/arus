import { addColumns, createTable, schemaMigrations } from '@nozbe/watermelondb/Schema/migrations';

import { billColumns, goalColumns, receiptFileColumn } from './schema';

/**
 * Riwayat migrasi skema. JANGAN mengubah langkah yang sudah dirilis; selalu tambah versi baru.
 */
export const migrations = schemaMigrations({
  migrations: [
    {
      // v2: tagihan berulang, target tabungan, lampiran foto struk.
      toVersion: 2,
      steps: [
        createTable({ name: 'bills', columns: billColumns }),
        createTable({ name: 'goals', columns: goalColumns }),
        addColumns({ table: 'transactions', columns: [receiptFileColumn] }),
      ],
    },
  ],
});
