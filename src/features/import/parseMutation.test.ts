import { parseMutationText } from './parseMutation';

const NOW = new Date(2026, 11, 12);

describe('parseMutationText', () => {
  it('format DB/CR dengan saldo, keterangan multi-baris', () => {
    const text = [
      'Tanggal  Keterangan  Nominal  Saldo',
      '25/11/2026 SALDO AWAL 1.700.000,00',
      '25/11/2026 PAYROLL PT CONTOH 8.500.000,00 CR 10.200.000,00',
      '10/12/2026 TRSF E-BANKING DB 1012/FTSCY/WS95051 500.000,00 DB 9.700.000,00',
      'ISI SALDO DANA',
      '10/12/2026 BIAYA ADM 12.500,00 DB 9.687.500,00',
    ].join('\n');
    const rows = parseMutationText(text, NOW);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ amount: 8_500_000, direction: 'in', balance: 10_200_000, uncertain: false });
    expect(rows[1]).toMatchObject({ amount: 500_000, direction: 'out' });
    expect(rows[1].description).toContain('ISI SALDO DANA'); // baris lanjutan digabung
    expect(rows[1].description).not.toContain('500.000');
    expect(rows[2]).toMatchObject({ amount: 12_500, direction: 'out' });
    expect(rows[0].date).toEqual(new Date(2026, 10, 25, 12));
  });

  it('tanpa penanda: arah dari selisih saldo', () => {
    const rows = parseMutationText(['01/12 KOPI 27.000,00 1.000.000,00', '02/12 REFUND 27.000,00 1.027.000,00', '03/12 BELI 3.000,00 1.024.000,00'].join('\n'), NOW);
    expect(rows.map((r) => r.direction)).toEqual(['out', 'in', 'out']);
    expect(rows[0].uncertain).toBe(true); // baris pertama tidak punya saldo sebelumnya
    expect(rows[1].uncertain).toBe(false);
  });

  it('CSV gaya Inggris dan tanda minus', () => {
    const rows = parseMutationText(['"03/12/2026";"QRIS TOKO SERBA ADA";"-74,300.00";"9,613,200.00"'].join('\n'), NOW);
    expect(rows[0]).toMatchObject({ amount: 74_300, direction: 'out', description: 'QRIS TOKO SERBA ADA' });
  });

  it('tahun tidak tercantum: bulan di masa depan dianggap tahun lalu', () => {
    const rows = parseMutationText('20 Nov TRANSFER MASUK 100.000,00 CR', new Date(2027, 0, 5));
    expect(rows[0].date.getFullYear()).toBe(2026);
  });

  it('nomor referensi polos tidak dianggap nominal & ref unik untuk transaksi kembar', () => {
    const rows = parseMutationText(['05/12/2026 KOPI 123456789 27.000,00 DB', '05/12/2026 KOPI 123456789 27.000,00 DB'].join('\n'), NOW);
    expect(rows.map((r) => r.amount)).toEqual([27_000, 27_000]);
    expect(rows[0].ref).not.toBe(rows[1].ref);
    // Stabil: impor ulang teks yang sama menghasilkan ref yang sama.
    expect(parseMutationText(['05/12/2026 KOPI 123456789 27.000,00 DB'].join('\n'), NOW)[0].ref).toBe(rows[0].ref);
  });
});
