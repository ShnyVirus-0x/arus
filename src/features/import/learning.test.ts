import type { Transaction } from '@/domain/types';

import { buildMemory, learnKey, memoryKey } from './learning';

const tx = (p: Partial<Transaction>): Transaction =>
  ({ id: 'x', type: 'expense', amount: 1, accountId: 'kuning', toAccountId: null, categoryId: 'lainnya', note: '', occurredAt: 0, source: 'mutation', externalRef: 'r', receiptFile: null, ...p }) as Transaction;

describe('belajar dari koreksi', () => {
  it('meringkas keterangan bank menjadi kunci pedagang', () => {
    expect(learnKey('Pembayaran QR ke GRAB TRANSPORT 606610227970')).toBe('GRAB TRANSPORT');
    expect(learnKey('Pembayaran QR ke IDM QRIS LIVIN 615312568670')).toBe('IDM QRIS LIVIN');
    expect(learnKey('Transaksi di EDC WATSONS CITIMALL KOTA (KID')).toBe('WATSONS CITIMALL KOTA KID');
    expect(learnKey('Transfer ke BANK MANDIRI NAMA ORANG 1120000000001')).toBe('BANK MANDIRI NAMA ORANG');
    expect(learnKey('Transfer BI Fast Dari BCA PENGIRIM FIKTIF 7100000001 -')).toBe('BCA PENGIRIM FIKTIF');
    expect(learnKey('Biaya transaksi bank Pembayaran Danatopup 8950000001')).toBe('BIAYA TRANSAKSI BANK');
    expect(learnKey('Pembayaran Traveloka Indonesia 22222751596569')).toBe('TRAVELOKA INDONESIA');
    expect(learnKey('123 456')).toBe('');
  });

  it('memakai pilihan pada transaksi terbaru; nomor referensi berbeda tetap dikenali', () => {
    const memory = buildMemory(
      [
        tx({ note: 'Pembayaran QR ke GRAB TRANSPORT 111', categoryId: 'lainnya', occurredAt: 1 }),
        tx({ note: 'Pembayaran QR ke GRAB TRANSPORT 222', categoryId: 'transport', occurredAt: 5 }), // dikoreksi
      ],
      'kuning',
    );
    expect(memory.get(memoryKey('out', 'Pembayaran QR ke GRAB TRANSPORT 999'))).toEqual({ kind: 'category', categoryId: 'transport' });
    expect(memory.get(memoryKey('in', 'Pembayaran QR ke GRAB TRANSPORT 999'))).toBeUndefined(); // arah beda
  });

  it('transfer ke rekening sendiri dipelajari relatif terhadap rekening yang diimpor', () => {
    const note = 'Transfer ke BANK MANDIRI NAMA SAYA 1120000000002';
    const txs = [tx({ type: 'transfer', note, categoryId: null, accountId: 'kuning', toAccountId: 'hitam' })];
    expect(buildMemory(txs, 'kuning').get(memoryKey('out', note))).toEqual({ kind: 'transfer', otherAccountId: 'hitam' });
    expect(buildMemory(txs, 'hitam').get(memoryKey('in', note))).toEqual({ kind: 'transfer', otherAccountId: 'kuning' });
    expect(buildMemory(txs, 'dana').size).toBe(0);
  });

  it('transaksi manual tidak dijadikan contoh', () => {
    expect(buildMemory([tx({ source: 'manual', note: 'Pembayaran QR ke GRAB TRANSPORT' })], 'kuning').size).toBe(0);
  });
});
