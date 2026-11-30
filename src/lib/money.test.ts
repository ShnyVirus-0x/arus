import { formatRupiah, formatRupiahCompact, isValidAmount } from './money';

describe('formatRupiah', () => {
  it('memakai titik ribuan', () => {
    expect(formatRupiah(12_480_500)).toBe('Rp 12.480.500');
    expect(formatRupiah(500)).toBe('Rp 500');
  });
  it('mode tanda', () => {
    expect(formatRupiah(-28_000)).toBe('−Rp 28.000');
    expect(formatRupiah(8_500_000, 'always')).toBe('+Rp 8.500.000');
    expect(formatRupiah(-1_000, 'never')).toBe('Rp 1.000');
    expect(formatRupiah(0, 'always')).toBe('Rp 0');
  });
});

describe('formatRupiahCompact', () => {
  it('ringkas', () => {
    expect(formatRupiahCompact(4_215_300)).toBe('Rp 4,2 jt');
    expect(formatRupiahCompact(8_000_000)).toBe('Rp 8 jt');
    expect(formatRupiahCompact(74_300)).toBe('Rp 74,3 rb');
    expect(formatRupiahCompact(5_000)).toBe('Rp 5.000');
  });
});

describe('isValidAmount', () => {
  it('hanya bilangan bulat positif dalam batas', () => {
    expect(isValidAmount(28_000)).toBe(true);
    expect(isValidAmount(0)).toBe(false);
    expect(isValidAmount(-1)).toBe(false);
    expect(isValidAmount(10.5)).toBe(false);
    expect(isValidAmount(Number.MAX_SAFE_INTEGER)).toBe(false);
  });
});
