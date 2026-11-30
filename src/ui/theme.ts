/**
 * Design token dari desain Arus. Semua warna teks sudah dicek kontrasnya
 * (≥ 4.5:1 terhadap latar putih/abu muda) agar tetap terbaca.
 */
export const colors = {
  background: '#F4F5F7',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F3F6',
  border: '#E5E7EB',
  divider: '#EEF0F3',

  text: '#0F172A',
  textMuted: '#5B6475',
  textOnDark: '#FFFFFF',
  textOnDarkMuted: '#CBD5E1',

  primary: '#2F5BEA',
  primaryPressed: '#1E40AF',
  primarySoft: '#EEF2FF',

  income: '#0F7B53',
  incomeOnDark: '#6EE7B7',
  expense: '#C2410C',
  expenseOnDark: '#FDBA74',

  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#9A3412',
  dangerSoft: '#FFEDD5',

  hero: '#0F172A',
  heroInner: '#1E293B',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 } as const;

export const radius = { sm: 10, md: 14, lg: 18, xl: 20, xxl: 24, pill: 999 } as const;

/** Ukuran sentuh minimum Apple HIG. */
export const MIN_TOUCH = 44;

export const type = {
  largeTitle: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  title: { fontSize: 22, fontWeight: '700' },
  heading: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 15, fontWeight: '400' },
  bodyStrong: { fontSize: 15, fontWeight: '600' },
  caption: { fontSize: 13, fontWeight: '400' },
  small: { fontSize: 12, fontWeight: '500' },
} as const;

/** Warna latar lembut dari warna utama: "#2F5BEA" → "#2F5BEA1F" (≈12% opasitas). */
export function tint(hex: string, alpha = '1F'): string {
  return /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${alpha}` : hex;
}
