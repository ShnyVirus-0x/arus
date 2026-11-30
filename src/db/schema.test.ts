import { migrate, SCHEMA_VERSION } from './schema';
import { createTestDatabase } from './testDb';

const fresh = async () => {
  const d = createTestDatabase();
  await migrate(d);
  return d;
};

describe('migrate', () => {
  it('database baru → versi terbaru, dan aman dijalankan ulang', async () => {
    const d = createTestDatabase();
    expect(await migrate(d)).toBe(SCHEMA_VERSION);
    expect(await migrate(d)).toBe(0);
    expect((await d.first<{ user_version: number }>('PRAGMA user_version'))?.user_version).toBe(SCHEMA_VERSION);
  });

  it('menolak database dari versi aplikasi yang lebih baru', async () => {
    const d = createTestDatabase();
    await d.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`);
    await expect(migrate(d)).rejects.toThrow('lebih baru');
  });
});

describe('constraint skema (pengaman lapis kedua di bawah validasi repository)', () => {
  const insertTx = (d: Awaited<ReturnType<typeof fresh>>, p: { type: string; amount: number; to: string | null; cat: string | null }) =>
    d.run(
      `INSERT INTO transactions (id, type, amount, account_id, to_account_id, category_id, note, occurred_at, source, created_at, updated_at)
       VALUES (?, ?, ?, 'a', ?, ?, '', 0, 'manual', 0, 0)`,
      [d.newId(), p.type, p.amount, p.to, p.cat],
    );

  it('nominal harus > 0 dan bentuk transfer konsisten', async () => {
    const d = await fresh();
    await expect(insertTx(d, { type: 'expense', amount: 0, to: null, cat: 'c' })).rejects.toThrow(/CHECK/);
    await expect(insertTx(d, { type: 'transfer', amount: 100, to: null, cat: null })).rejects.toThrow(/CHECK/);
    await expect(insertTx(d, { type: 'expense', amount: 100, to: 'b', cat: 'c' })).rejects.toThrow(/CHECK/);
    await expect(insertTx(d, { type: 'expense', amount: 100, to: null, cat: 'c' })).resolves.toBeUndefined();
  });

  it('hanya satu anggaran total', async () => {
    const d = await fresh();
    const add = () => d.run('INSERT INTO budgets (id, category_id, amount, created_at, updated_at) VALUES (?, NULL, 1000, 0, 0)', [d.newId()]);
    await add();
    await expect(add()).rejects.toThrow(/UNIQUE/);
  });

  it('transaksi gagal di tengah dibatalkan seluruhnya', async () => {
    const d = await fresh();
    await expect(
      d.transaction(async (tx) => {
        await tx.run("INSERT INTO kv (key, value) VALUES ('x', '1')");
        throw new Error('gagal');
      }),
    ).rejects.toThrow('gagal');
    expect(await d.first('SELECT * FROM kv WHERE key = ?', ['x'])).toBeNull();
  });
});
