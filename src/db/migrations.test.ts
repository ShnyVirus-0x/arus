/**
 * Menjaga konsistensi skema & migrasi: skema terbaru HARUS sama dengan
 * "skema v1 + semua langkah migrasi". Jika seseorang mengubah schema.ts tanpa
 * menambah migrasi, test ini gagal sebelum pengguna kehilangan data.
 */
import { migrations } from './migrations';
import { schema } from './schema';

/** Snapshot skema v1 yang sudah dirilis. JANGAN diubah. */
const V1: Record<string, string[]> = {
  accounts: ['name', 'kind', 'initial_balance', 'color', 'is_hidden_on_home', 'sort_order', 'archived_at', 'created_at', 'updated_at'],
  categories: ['name', 'type', 'icon', 'color', 'sort_order', 'archived_at', 'created_at', 'updated_at'],
  transactions: ['type', 'amount', 'account_id', 'to_account_id', 'category_id', 'note', 'occurred_at', 'source', 'external_ref', 'created_at', 'updated_at'],
  budgets: ['category_id', 'amount', 'created_at', 'updated_at'],
};

type Step =
  | { type: 'create_table'; schema: { name: string; columnArray: { name: string }[] } }
  | { type: 'add_columns'; table: string; columns: { name: string }[] };

it('skema terbaru = v1 + langkah migrasi', () => {
  const tables: Record<string, string[]> = JSON.parse(JSON.stringify(V1));
  const sorted = [...(migrations as unknown as { sortedMigrations: { toVersion: number; steps: Step[] }[] }).sortedMigrations];
  for (const m of sorted) {
    for (const step of m.steps) {
      if (step.type === 'create_table') tables[step.schema.name] = step.schema.columnArray.map((c) => c.name);
      else if (step.type === 'add_columns') tables[step.table].push(...step.columns.map((c) => c.name));
    }
  }

  const actual = Object.fromEntries(Object.values(schema.tables).map((t) => [t.name, t.columnArray.map((c) => c.name)]));
  const sortCols = (x: Record<string, string[]>) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, [...v].sort()]));
  expect(sortCols(tables)).toEqual(sortCols(actual));
  expect(Math.max(...sorted.map((m) => m.toVersion))).toBe(schema.version);
});
