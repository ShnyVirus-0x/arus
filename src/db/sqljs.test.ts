/**
 * Adapter PWA (sql.js / SQLite WebAssembly) diuji dengan sql.js asli:
 * migrasi, constraint, transaksi, dan simpan → muat ulang (persistensi ke IndexedDB).
 */
import { migrate, SCHEMA_VERSION } from './schema';
import { createSqlJsDatabase, type SqlJsDatabase } from './sqljs';

type SqlJsStatic = { Database: new (data?: Uint8Array) => SqlJsDatabase };
let SQL: SqlJsStatic;

beforeAll(async () => {
  const initSqlJs = jest.requireActual('sql.js') as (config?: object) => Promise<SqlJsStatic>;
  SQL = await initSqlJs();
});

const open = (bytes?: Uint8Array) => {
  const conn = new SQL.Database(bytes);
  let n = 0;
  const writes = { count: 0 };
  const db = createSqlJsDatabase(conn, () => `id-${++n}`, () => writes.count++);
  return { conn, db, writes };
};

it('migrasi berjalan dan aman diulang', async () => {
  const { db } = open();
  expect(await migrate(db)).toBe(SCHEMA_VERSION);
  expect(await migrate(db)).toBe(0);
});

it('constraint skema aktif (sama dengan iOS)', async () => {
  const { db } = open();
  await migrate(db);
  await expect(
    db.run(
      `INSERT INTO transactions (id, type, amount, account_id, note, occurred_at, source, created_at, updated_at, category_id)
       VALUES ('x', 'expense', 0, 'a', '', 0, 'manual', 0, 0, 'c')`,
    ),
  ).rejects.toThrow(/CHECK/);
});

it('transaksi gagal dibatalkan; onWrite hanya setelah commit', async () => {
  const { db, writes } = open();
  await migrate(db);
  const before = writes.count;
  await expect(
    db.transaction(async (tx) => {
      await tx.run("INSERT INTO kv (key, value) VALUES ('a', '1')");
      throw new Error('gagal');
    }),
  ).rejects.toThrow('gagal');
  expect(await db.first('SELECT * FROM kv WHERE key = ?', ['a'])).toBeNull();
  expect(writes.count).toBe(before); // rollback: tidak ada yang perlu disimpan

  await db.transaction(async (tx) => {
    await tx.run("INSERT INTO kv (key, value) VALUES ('b', '2')");
    await tx.run("INSERT INTO kv (key, value) VALUES ('c', '3')");
  });
  expect(writes.count).toBe(before + 1); // satu kali simpan untuk satu transaksi
});

it('export → muat ulang mempertahankan data dan versi skema (persistensi PWA)', async () => {
  const first = open();
  await migrate(first.db);
  await first.db.run("INSERT INTO kv (key, value) VALUES ('settings', '{\"payday\":25}')");
  const bytes = first.conn.export();

  const reopened = open(bytes);
  expect(await migrate(reopened.db)).toBe(0);
  expect(await reopened.db.first<{ value: string }>('SELECT value FROM kv WHERE key = ?', ['settings'])).toEqual({ value: '{"payday":25}' });
});
