import { buildExternalTransfer, parseRecipients, rememberRecipient, transferNote } from './externalTransfer';

const AT = new Date(2026, 10, 30, 10, 0).getTime();
const base = { accountId: 'mandiri', amount: 500_000, categoryId: 'cat-transfer', feeCategoryId: 'cat-admin', occurredAt: AT };

describe('transfer ke rekening lain', () => {
  it('tanpa biaya admin: satu pengeluaran dengan catatan tujuan', () => {
    const list = buildExternalTransfer({ ...base, fee: 0, recipient: { bank: ' BCA ', name: 'Budi  Santoso' }, note: 'bayar arisan' });
    expect(list).toEqual([
      { type: 'expense', accountId: 'mandiri', amount: 500_000, categoryId: 'cat-transfer', note: 'Transfer ke BCA · Budi Santoso · bayar arisan', occurredAt: AT },
    ]);
  });

  it('dengan biaya admin: dua pengeluaran, admin di kategori sendiri dan sesudah transfer', () => {
    const list = buildExternalTransfer({ ...base, fee: 2_500, recipient: { bank: 'BRI', name: '' } });
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ amount: 500_000, note: 'Transfer ke BRI' });
    expect(list[1]).toMatchObject({ type: 'expense', amount: 2_500, categoryId: 'cat-admin', note: 'Biaya admin transfer ke BRI', occurredAt: AT + 1 });
  });

  it('menolak tujuan kosong dan biaya admin tidak wajar', () => {
    expect(() => buildExternalTransfer({ ...base, fee: 0, recipient: { bank: '   ', name: 'Budi' } })).toThrow('tujuan');
    expect(() => buildExternalTransfer({ ...base, fee: -1, recipient: { bank: 'BCA', name: '' } })).toThrow('admin');
    expect(() => buildExternalTransfer({ ...base, fee: 250_000, recipient: { bank: 'BCA', name: '' } })).toThrow('admin');
    expect(() => buildExternalTransfer({ ...base, fee: 1.5, recipient: { bank: 'BCA', name: '' } })).toThrow('admin');
  });

  it('catatan dibatasi 500 karakter', () => {
    expect(transferNote({ bank: 'BCA', name: 'X' }, 'a'.repeat(600))).toHaveLength(500);
  });

  it('penerima terakhir: terbaru di depan, tanpa duplikat, maksimal 6', () => {
    let list = [{ bank: 'BCA', name: 'Budi' }, { bank: 'DANA', name: 'Ibu' }];
    list = rememberRecipient(list, { bank: 'dana', name: 'ibu' });
    expect(list).toEqual([{ bank: 'dana', name: 'ibu' }, { bank: 'BCA', name: 'Budi' }]);
    for (let i = 0; i < 10; i++) list = rememberRecipient(list, { bank: `Bank ${i}`, name: '' });
    expect(list).toHaveLength(6);
    expect(list[0].bank).toBe('Bank 9');
    expect(rememberRecipient(list, { bank: ' ', name: 'x' })).toEqual(list);
  });

  it('data penerima dari penyimpanan yang rusak diabaikan', () => {
    expect(parseRecipients(null)).toEqual([]);
    expect(parseRecipients('x')).toEqual([]);
    expect(parseRecipients([{ bank: 'BCA', name: 'A' }, { bank: 1 }, null, { bank: '', name: 'B' }])).toEqual([{ bank: 'BCA', name: 'A' }]);
  });
});
