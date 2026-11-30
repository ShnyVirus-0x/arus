import { getPayPeriod, getPreviousPayPeriod, isInPeriod } from './period';

const d = (y: number, m: number, day: number, h = 12) => new Date(y, m - 1, day, h);
const ymd = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()];

describe('getPayPeriod (gajian tanggal 25)', () => {
  it('di tengah periode: 12 Des → 25 Nov s/d 24 Des', () => {
    const p = getPayPeriod(d(2026, 12, 12), 25);
    expect(ymd(p.start)).toEqual([2026, 11, 25]);
    expect(ymd(p.end)).toEqual([2026, 12, 25]);
    expect(ymd(p.lastDay)).toEqual([2026, 12, 24]);
    expect(p.totalDays).toBe(30);
    expect(p.dayNumber).toBe(18);
    expect(p.daysLeft).toBe(13);
    expect(p.label).toBe('25 Nov – 24 Des');
  });

  it('otomatis berganti tepat di tanggal gajian', () => {
    const before = getPayPeriod(d(2026, 12, 24, 23), 25);
    const after = getPayPeriod(d(2026, 12, 25, 0), 25);
    expect(before.daysLeft).toBe(1);
    expect(ymd(after.start)).toEqual([2026, 12, 25]);
    expect(after.dayNumber).toBe(1);
    expect(after.label).toBe('25 Des 2026 – 24 Jan 2027');
  });

  it('melewati pergantian tahun', () => {
    const p = getPayPeriod(d(2027, 1, 5), 25);
    expect(ymd(p.start)).toEqual([2026, 12, 25]);
    expect(ymd(p.end)).toEqual([2027, 1, 25]);
    expect(p.totalDays).toBe(31);
  });

  it('periode sebelumnya', () => {
    const prev = getPreviousPayPeriod(getPayPeriod(d(2026, 12, 12), 25), 25);
    expect(ymd(prev.start)).toEqual([2026, 10, 25]);
    expect(ymd(prev.end)).toEqual([2026, 11, 25]);
  });
});

describe('getPayPeriod: kasus tepi', () => {
  it('gajian tgl 31 di bulan pendek memakai hari terakhir bulan', () => {
    const p = getPayPeriod(d(2027, 3, 15), 31);
    expect(ymd(p.start)).toEqual([2027, 2, 28]);
    expect(ymd(p.end)).toEqual([2027, 3, 31]);
  });

  it('gajian tgl 1 berarti periode = bulan kalender', () => {
    const p = getPayPeriod(d(2027, 2, 10), 1);
    expect(ymd(p.start)).toEqual([2027, 2, 1]);
    expect(p.totalDays).toBe(28);
  });

  it('aturan hari kerja: 25 Des 2027 (Sabtu) maju ke Jumat 24 Des', () => {
    const p = getPayPeriod(d(2027, 12, 24), 25, 'previous-workday');
    expect(ymd(p.start)).toEqual([2027, 12, 24]);
    expect(p.dayNumber).toBe(1);
  });

  it('aturan hari kerja bisa memajukan gajian ke bulan sebelumnya', () => {
    // 1 Mei 2027 hari Sabtu → maju ke Jumat 30 Apr.
    const p = getPayPeriod(d(2027, 4, 30), 1, 'previous-workday');
    expect(ymd(p.start)).toEqual([2027, 4, 30]);
  });

  it('menolak tanggal gajian tidak valid', () => {
    expect(() => getPayPeriod(d(2026, 12, 1), 0)).toThrow(RangeError);
    expect(() => getPayPeriod(d(2026, 12, 1), 32)).toThrow(RangeError);
    expect(() => getPayPeriod(d(2026, 12, 1), 2.5)).toThrow(RangeError);
  });
});

describe('isInPeriod', () => {
  const p = getPayPeriod(d(2026, 12, 12), 25);
  it('awal inklusif, akhir eksklusif', () => {
    expect(isInPeriod(new Date(2026, 10, 25, 0, 0).getTime(), p)).toBe(true);
    expect(isInPeriod(new Date(2026, 11, 24, 23, 59).getTime(), p)).toBe(true);
    expect(isInPeriod(new Date(2026, 11, 25, 0, 0).getTime(), p)).toBe(false);
    expect(isInPeriod(new Date(2026, 10, 24, 23, 59).getTime(), p)).toBe(false);
  });
});
