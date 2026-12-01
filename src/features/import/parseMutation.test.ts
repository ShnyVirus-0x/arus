import { suggestCategoryId } from './categorize';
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

  // Susunan e-Statement dwibahasa (SIMULASI, belum diverifikasi dengan file asli):
  // satu transaksi tersebar di beberapa baris, ada kop halaman di tengah, nominal bertanda.
  it('e-Statement multi-baris dengan nomor urut, jam, dan kop halaman', () => {
    const text = [
      'PT Bank Mandiri (Persero) Tbk.',
      'Menara Mandiri 1 Jalan Jenderal Sudirman',
      'Kav. 54-55, Jakarta 12190, Indonesia',
      'Nama/  Name  :  NASABAH CONTOH',
      'Periode/  Period  :  01 Apr 2026 - 30 Apr 2026  1 dari 6',
      'No  Tanggal  Keterangan  Nominal (IDR)  Saldo (IDR)',
      'Saldo Awal  2.000.000,00',
      '1  01 Apr 2026  Transfer dari',
      '10:21:33 WIB  NAMA PENGIRIM  +1.500.000,00  3.500.000,00',
      '2  02 Apr 2026  Pembayaran QRIS',
      '08:05:10 WIB  WARUNG KOPI',
      '-25.000,00  3.475.000,00',
      'Periode/  Period  :  01 Apr 2026 - 30 Apr 2026  2 dari 6',
      'No  Tanggal  Keterangan  Nominal (IDR)  Saldo (IDR)',
      '3  03 Apr 2026  Biaya Administrasi  -12.500,00  3.462.500,00',
    ].join('\n');
    const rows = parseMutationText(text, NOW);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ amount: 1_500_000, direction: 'in', balance: 3_500_000, uncertain: false });
    expect(rows[0].date).toEqual(new Date(2026, 3, 1, 12));
    expect(rows[0].description).toBe('Transfer dari NAMA PENGIRIM');
    expect(rows[1]).toMatchObject({ amount: 25_000, direction: 'out', balance: 3_475_000, description: 'Pembayaran QRIS WARUNG KOPI' });
    expect(rows[2]).toMatchObject({ amount: 12_500, direction: 'out', description: 'Biaya Administrasi' });
  });

  it('tanpa tanda +/−: arah dari selisih saldo antar blok', () => {
    const text = ['01 Apr 2026  Gaji', 'PAYROLL', '8.500.000,00  9.000.000,00', '02 Apr 2026  Tarik tunai', '500.000,00  8.500.000,00'].join('\n');
    const rows = parseMutationText(text, NOW);
    expect(rows.map((r) => [r.amount, r.direction])).toEqual([
      [8_500_000, 'out'], // baris pertama tanpa saldo sebelumnya → tebakan, ditandai uncertain
      [500_000, 'out'],
    ]);
    expect(rows[0].uncertain).toBe(true);
    expect(rows[1].uncertain).toBe(false);
  });

  it('baris kop/kaki halaman tidak pernah menjadi transaksi', () => {
    expect(parseMutationText(['Periode/ Period : 01 Apr 2026 - 30 Apr 2026', 'Total Debit 1.000.000,00', 'Saldo Akhir 5.000.000,00'].join('\n'), NOW)).toEqual([]);
  });
});



describe('saran kategori hasil impor', () => {
  const cats = ['Makanan', 'Tagihan', 'Biaya Admin', 'Transfer Keluar', 'Lainnya'].map((name, i) => ({
    id: `c${i}`,
    name,
    type: 'expense' as const,
    icon: 'tag.fill',
    color: '#000',
    sortOrder: i,
    isArchived: false,
  }));
  const nameOf = (text: string) => cats.find((c) => c.id === suggestCategoryId(text, 'expense', cats))?.name;
  it('biaya admin, transfer keluar, dan tetap mendahulukan aturan spesifik', () => {
    expect(nameOf('Biaya Administrasi')).toBe('Biaya Admin');
    expect(nameOf('TRSF E-BANKING DB KE BUDI')).toBe('Transfer Keluar');
    expect(nameOf('Transfer BI-FAST ke BCA')).toBe('Transfer Keluar');
    expect(nameOf('Pembayaran QRIS WARUNG KOPI')).toBe('Makanan');
    expect(nameOf('PEMBELIAN PLN PRABAYAR')).toBe('Tagihan');
  });
});
