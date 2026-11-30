import { schemaMigrations } from '@nozbe/watermelondb/Schema/migrations';

/**
 * Riwayat migrasi skema. Versi 1 adalah skema awal, jadi belum ada langkah.
 *
 * Contoh menambah kolom di versi 2 (sekaligus naikkan schema.version ke 2):
 *
 *   { toVersion: 2, steps: [addColumns({ table: 'transactions', columns: [
 *     { name: 'receipt_file', type: 'string', isOptional: true },
 *   ] })] }
 */
export const migrations = schemaMigrations({
  migrations: [],
});
