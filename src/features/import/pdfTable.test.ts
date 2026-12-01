import { parseMutationText } from './parseMutation';
import { itemsToLines, type PdfItem } from './pdfTable';

/**
 * Tata letak tiruan yang meniru e-Statement Mandiri dwibahasa (posisi diambil dari contoh
 * nyata, ISI DIGANTI data fiktif). Satuan: px tangkapan layar, dibalik ke koordinat PDF.
 */
const H = 1200;
const at = (str: string, x: number, px: number): PdfItem => ({ str, x, y: H - px });

function row(no: string, top: number, date: string, time: string, remarks: string[], amount: string, balance: string): PdfItem[] {
  // Nominal & nomor di tengah sel; tanggal sedikit di atas tengah, jam di bawahnya;
  // keterangan berjarak 19px dan terpusat vertikal (baris pertama bisa DI ATAS tanggal).
  const center = top + 20;
  const first = center - ((remarks.length - 1) * 19) / 2;
  return [
    at(no, 45, center),
    at(date, 110, center - 8),
    at(time, 110, center + 9),
    ...remarks.map((r, i) => at(r, 250, first + i * 19)),
    at(amount, 760, center),
    at(balance, 1030, center),
  ];
}

const PAGE: PdfItem[] = [
  at('PT Bank Mandiri (Persero) Tbk.', 40, 0),
  at('Nama/ Name : NASABAH CONTOH', 40, 10),
  at('Periode/ Period : 01 Jun 2026 - 30 Jun 2026', 40, 20),
  at('2 dari 6', 700, 20),
  at('No', 45, 40), at('Tanggal', 110, 40), at('Keterangan', 250, 40), at('Nominal (IDR)', 750, 40), at('Saldo (IDR)', 1020, 40),
  at('No', 45, 58), at('Date', 110, 58), at('Remarks', 250, 58), at('Amount (IDR)', 760, 58), at('Balance (IDR)', 1030, 58),
  ...row('1', 114, '01 Jun 2026', '02:27:06 WIB', ['Biaya transaksi bank', 'Pembayaran Danatopup', '89500000000000001'], '-1.000,00', '843.445,00'),
  ...row('2', 204, '01 Jun 2026', '02:27:06 WIB', ['Pembayaran Danatopup', '89500000000000001'], '-100.000,00', '743.445,00'),
  ...row('3', 294, '02 Jun 2026', '12:13:42 WIB', ['Pembayaran QR', 'ke IDM QRIS LIVIN', '615300000001'], '-43.300,00', '700.145,00'),
  ...row('4', 384, '04 Jun 2026', '10:29:57 WIB', ['Biaya transfer BI Fast'], '-2.500,00', '697.645,00'),
  ...row('5', 474, '19 Jun 2026', '11:20:54 WIB', ['Transfer BI Fast', 'Dari BCA', 'PENGIRIM FIKTIF 7100000001', '-'], '+2.000.000,00', '2.697.645,00'),
  ...row('6', 564, '23 Jun 2026', '08:35:44 WIB', ['Transfer antar Mandiri', 'DARI PT CONTOH JAYA', '-RInXEM Tarik Cash', 'Transfer Fee 1780000000000000001'], '+8.847.823,00', '11.545.468,00'),
];

describe('PDF tabel mutasi → satu baris per transaksi', () => {
  it('setiap transaksi jadi satu baris, keterangan baris pertama tidak lari ke transaksi sebelumnya', () => {
    const lines = itemsToLines(PAGE);
    const tx = lines.filter((l) => /^\d+ {2}\d{2} \w{3} 2026/.test(l));
    expect(tx).toHaveLength(6);
    expect(tx[0]).toBe('1  01 Jun 2026 02:27:06 WIB  Biaya transaksi bank Pembayaran Danatopup 89500000000000001  -1.000,00  843.445,00');
    expect(tx[1]).toBe('2  01 Jun 2026 02:27:06 WIB  Pembayaran Danatopup 89500000000000001  -100.000,00  743.445,00');
    // Kop & judul kolom tetap terpisah (bukan bagian transaksi).
    expect(lines.slice(0, 5).join('|')).toContain('Periode/ Period');
  });

  it('hasilnya terbaca parser dengan nominal, arah, saldo, dan keterangan bersih', () => {
    const rows = parseMutationText(itemsToLines(PAGE).join('\n'), new Date(2026, 11, 1));
    expect(rows.map((r) => [r.amount, r.direction, r.balance])).toEqual([
      [1_000, 'out', 843_445],
      [100_000, 'out', 743_445],
      [43_300, 'out', 700_145],
      [2_500, 'out', 697_645],
      [2_000_000, 'in', 2_697_645],
      [8_847_823, 'in', 11_545_468],
    ]);
    expect(rows.every((r) => !r.uncertain)).toBe(true);
    expect(rows[0].description).toBe('Biaya transaksi bank Pembayaran Danatopup');
    expect(rows[2].description).toBe('Pembayaran QR ke IDM QRIS LIVIN');
    expect(rows[4].description).toBe('Transfer BI Fast Dari BCA PENGIRIM FIKTIF');
    expect(rows[0].date).toEqual(new Date(2026, 5, 1, 12));
  });

  it('tanpa nominal bertanda: kembali ke pengelompokan per baris biasa', () => {
    expect(itemsToLines([at('B', 200, 10), at('A', 10, 10), at('C', 10, 30)])).toEqual(['A  B', 'C']);
  });
});
