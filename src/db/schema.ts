import { appSchema, tableSchema, type ColumnSchema } from '@nozbe/watermelondb';

/**
 * Skema database lokal (SQLite via WatermelonDB).
 *
 * Aturan:
 * - Nominal uang disimpan sebagai INTEGER rupiah (kolom `number`), tidak pernah float.
 * - Waktu disimpan sebagai epoch milidetik.
 * - Setiap perubahan skema WAJIB menaikkan `SCHEMA_VERSION` DAN menambah langkah di migrations.ts,
 *   jika tidak, data pengguna yang sudah ada bisa hilang saat update aplikasi.
 */
export const SCHEMA_VERSION = 2;

const timestamps: ColumnSchema[] = [
  { name: 'created_at', type: 'number' },
  { name: 'updated_at', type: 'number' },
];

// Kolom tabel baru di v2 diekspor agar migrasi memakai definisi yang sama persis.
export const billColumns: ColumnSchema[] = [
  { name: 'name', type: 'string' },
  { name: 'amount', type: 'number' },
  { name: 'due_day', type: 'number' }, // 1–31
  { name: 'account_id', type: 'string', isIndexed: true },
  { name: 'category_id', type: 'string', isIndexed: true },
  { name: 'is_active', type: 'boolean' },
  { name: 'last_paid_month', type: 'string', isOptional: true }, // "2026-12"
  ...timestamps,
];

export const goalColumns: ColumnSchema[] = [
  { name: 'name', type: 'string' },
  { name: 'target_amount', type: 'number' },
  { name: 'saved_amount', type: 'number' },
  { name: 'deadline', type: 'number', isOptional: true }, // awal bulan target, epoch ms
  { name: 'color', type: 'string' },
  { name: 'archived_at', type: 'number', isOptional: true },
  ...timestamps,
];

export const receiptFileColumn: ColumnSchema = { name: 'receipt_file', type: 'string', isOptional: true };

export const schema = appSchema({
  version: SCHEMA_VERSION,
  tables: [
    tableSchema({
      name: 'accounts',
      columns: [
        { name: 'name', type: 'string' },
        { name: 'kind', type: 'string' }, // bank | ewallet | cash
        { name: 'initial_balance', type: 'number' },
        { name: 'color', type: 'string' },
        { name: 'is_hidden_on_home', type: 'boolean' },
        { name: 'sort_order', type: 'number' },
        { name: 'archived_at', type: 'number', isOptional: true },
        ...timestamps,
      ],
    }),
    tableSchema({
      name: 'categories',
      columns: [
        { name: 'name', type: 'string' },
        { name: 'type', type: 'string' }, // expense | income
        { name: 'icon', type: 'string' },
        { name: 'color', type: 'string' },
        { name: 'sort_order', type: 'number' },
        { name: 'archived_at', type: 'number', isOptional: true },
        ...timestamps,
      ],
    }),
    tableSchema({
      name: 'transactions',
      columns: [
        { name: 'type', type: 'string' }, // expense | income | transfer
        { name: 'amount', type: 'number' },
        { name: 'account_id', type: 'string', isIndexed: true },
        { name: 'to_account_id', type: 'string', isOptional: true, isIndexed: true },
        { name: 'category_id', type: 'string', isOptional: true, isIndexed: true },
        { name: 'note', type: 'string' },
        { name: 'occurred_at', type: 'number', isIndexed: true },
        { name: 'source', type: 'string' }, // manual | receipt | mutation | ewallet
        // ID referensi dari mutasi bank/struk untuk mencegah impor ganda.
        { name: 'external_ref', type: 'string', isOptional: true, isIndexed: true },
        receiptFileColumn, // v2: nama file foto struk (relatif, bukan path absolut)
        ...timestamps,
      ],
    }),
    tableSchema({
      name: 'budgets',
      columns: [
        { name: 'category_id', type: 'string', isOptional: true, isIndexed: true }, // null = total
        { name: 'amount', type: 'number' },
        ...timestamps,
      ],
    }),
    tableSchema({ name: 'bills', columns: billColumns }),
    tableSchema({ name: 'goals', columns: goalColumns }),
  ],
});
