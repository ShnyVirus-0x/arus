import { appSchema, tableSchema } from '@nozbe/watermelondb';

/**
 * Skema database lokal (SQLite via WatermelonDB).
 *
 * Aturan:
 * - Nominal uang disimpan sebagai INTEGER rupiah (kolom `number`), tidak pernah float.
 * - Waktu disimpan sebagai epoch milidetik.
 * - Setiap perubahan skema WAJIB menaikkan `version` DAN menambah langkah di migrations.ts,
 *   jika tidak, data pengguna yang sudah ada bisa hilang saat update aplikasi.
 */
export const schema = appSchema({
  version: 1,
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
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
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
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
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
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'budgets',
      columns: [
        { name: 'category_id', type: 'string', isOptional: true, isIndexed: true }, // null = total
        { name: 'amount', type: 'number' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
  ],
});
