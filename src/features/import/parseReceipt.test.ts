import { parseReceipt, toRupiah } from './parseReceipt';

const NOW = new Date(2026, 11, 12, 12, 0);

describe('toRupiah', () => {
  it.each([
    ['28.000', 28000],
    ['1.250.000', 1250000],
    ['28.000,00', 28000],
    ['28000', 28000],
    ['50', null],
  ])('%s → %s', (input, expected) => {
    expect(toRupiah(input)).toBe(expected);
  });
});

describe('parseReceipt', () => {
  const minimarket = [
    'TOKO SERBA ADA',
    'Jl. Merdeka No. 10 Bandung',
    'NPWP 01.234.567.8-999.000',
    '11/12/2026 19:12  KASIR: RINA',
    'INDOMIE GORENG',
    '5 x 3.100        15.500',
    'SUSU UHT 1L       18.900',
    'BERAS 2KG         39.900',
    'SUBTOTAL          74.300',
    'TOTAL BELANJA     74.300',
    'TUNAI            100.000',
    'KEMBALI           25.700',
  ];

  it('membaca total, tanggal, toko, dan barang dengan keyakinan tinggi', () => {
    const r = parseReceipt(minimarket, NOW);
    expect(r.total).toBe(74300);
    expect(r.confidence).toBe('high');
    expect(r.merchant).toBe('Toko Serba Ada');
    expect(r.date?.getTime()).toBe(new Date(2026, 11, 11, 19, 12).getTime());
    expect(r.payment).toBe('cash');
    expect(r.items).toEqual([
      { name: 'INDOMIE GORENG', amount: 15500 },
      { name: 'SUSU UHT 1L', amount: 18900 },
      { name: 'BERAS 2KG', amount: 39900 },
    ]);
  });

  it('total di baris berikutnya, format desimal, QRIS', () => {
    const r = parseReceipt(['WARUNG KOPI', 'GRAND TOTAL', 'Rp 28.000,00', 'QRIS'], NOW);
    expect(r.total).toBe(28000);
    expect(r.payment).toBe('qris');
  });

  it('tanpa kata kunci total → keyakinan rendah', () => {
    const r = parseReceipt(['TOKO ABC', 'BARANG A  12.000', 'BARANG B  30.000'], NOW);
    expect(r.total).toBe(30000);
    expect(r.confidence).toBe('low');
  });

  it('menolak tanggal tidak valid / masa depan', () => {
    expect(parseReceipt(['31/02/2026', 'TOTAL 10.000'], NOW).date).toBeNull();
    expect(parseReceipt(['20/12/2027', 'TOTAL 10.000'], NOW).date).toBeNull();
    expect(parseReceipt(['11 Des 2026 08:30', 'TOTAL 10.000'], NOW).date).toEqual(new Date(2026, 11, 11, 8, 30));
  });
});
