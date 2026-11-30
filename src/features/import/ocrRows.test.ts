import { groupIntoRows } from './ocrRows';

it('menggabungkan label kiri dan angka kanan yang sejajar', () => {
  const rows = groupIntoRows([
    { text: '74.300', frame: { top: 102, left: 300, width: 80, height: 20 } },
    { text: 'TOKO SERBA ADA', frame: { top: 10, left: 40, width: 200, height: 24 } },
    { text: 'TOTAL BELANJA', frame: { top: 100, left: 20, width: 150, height: 20 } },
  ]);
  expect(rows).toEqual(['TOKO SERBA ADA', 'TOTAL BELANJA  74.300']);
});

it('tanpa posisi: urutan asli dipertahankan', () => {
  expect(groupIntoRows([{ text: 'a' }, { text: 'b' }])).toEqual(['a', 'b']);
});
