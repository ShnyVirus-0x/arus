import { budgetProgress, safeDailySpend } from './budgetMath';

describe('safeDailySpend', () => {
  it('membulatkan ke bawah ke ratusan', () => {
    expect(safeDailySpend(1_784_700, 13)).toBe(137_200);
  });
  it('nol bila anggaran habis atau periode selesai', () => {
    expect(safeDailySpend(-5_000, 10)).toBe(0);
    expect(safeDailySpend(100_000, 0)).toBe(0);
  });
});

describe('budgetProgress', () => {
  it.each([
    [1_000_000, 500_000, 'safe'],
    [1_000_000, 800_000, 'warning'],
    [1_500_000, 1_420_000, 'critical'],
    [1_000_000, 1_000_001, 'over'],
  ] as const)('limit %d, spent %d → %s', (limit, spent, status) => {
    expect(budgetProgress(limit, spent).status).toBe(status);
  });

  it('menghitung sisa', () => {
    expect(budgetProgress(6_000_000, 4_215_300).remaining).toBe(1_784_700);
  });
});
