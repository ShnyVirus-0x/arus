import { isSelectableDay, monthGrid, periodOf, recentBackdate, rememberBackdate, withDay } from './quickDates';

const NOW = new Date(2026, 10, 30, 13, 31); // Sen, 30 Nov 2026

describe('pemilih tanggal cepat', () => {
  it('withDay mengganti tanggal, mempertahankan jam', () => {
    expect(withDay(new Date(2026, 10, 30, 13, 31), new Date(2026, 9, 20))).toEqual(new Date(2026, 9, 20, 13, 31));
  });

  it('kisi November 2026 dimulai Senin (1 Nov = Minggu → 6 sel kosong)', () => {
    const g = monthGrid(2026, 10);
    expect(g[0].slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(g[0][6]).toEqual(new Date(2026, 10, 1));
    expect(g.flat().filter(Boolean)).toHaveLength(30);
    expect(g.every((w) => w.length === 7)).toBe(true);
  });

  it('Februari tahun kabisat', () => {
    expect(monthGrid(2028, 1).flat().filter(Boolean)).toHaveLength(29);
  });

  it('menentukan periode gajian (tgl 25)', () => {
    expect(periodOf(new Date(2026, 10, 25), NOW, 25, 'none')).toEqual({ offset: 0, range: '25 Nov – 24 Des', name: 'Periode berjalan' });
    expect(periodOf(new Date(2026, 10, 20), NOW, 25, 'none')).toEqual({ offset: -1, range: '25 Okt – 24 Nov', name: 'Periode lalu' });
    expect(periodOf(new Date(2026, 9, 24), NOW, 25, 'none')).toMatchObject({ offset: -2, name: '2 periode lalu' });
    expect(periodOf(new Date(2025, 11, 31), NOW, 25, 'none')).toMatchObject({ offset: -11, range: '25 Des 2025 – 24 Jan 2026' });
  });

  it('periode dengan aturan hari kerja sebelumnya', () => {
    // 25 Okt 2026 = Minggu → gajian maju ke Jum 23 Okt; 23 Okt sudah periode lalu.
    expect(periodOf(new Date(2026, 9, 23), NOW, 25, 'previous-workday')).toMatchObject({ offset: -1 });
    expect(periodOf(new Date(2026, 9, 22), NOW, 25, 'previous-workday')).toMatchObject({ offset: -2 });
  });

  it('hari depan tidak bisa dipilih', () => {
    expect(isSelectableDay(new Date(2026, 10, 30, 23, 59), NOW)).toBe(true);
    expect(isSelectableDay(new Date(2026, 11, 1), NOW)).toBe(false);
  });

  it('tanggal terakhir dipakai: diingat 30 menit, bukan untuk hari ini/kemarin', () => {
    rememberBackdate(new Date(2026, 10, 20), NOW);
    expect(recentBackdate(new Date(NOW.getTime() + 60_000))).toEqual(new Date(2026, 10, 20));
    expect(recentBackdate(new Date(NOW.getTime() + 31 * 60_000))).toBeNull();
    rememberBackdate(new Date(2026, 10, 29), NOW);
    expect(recentBackdate(NOW)).toBeNull();
    rememberBackdate(NOW, NOW);
    expect(recentBackdate(NOW)).toBeNull();
  });
});
