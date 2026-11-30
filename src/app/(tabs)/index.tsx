import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { reconcileAccountBalance, setBudget } from '@/data/repositories';
import { useDashboard, type AccountRow } from '@/features/dashboard/useDashboard';
import { TransactionRow } from '@/features/transactions/TransactionRow';
import { formatLongDate, greeting } from '@/lib/date';
import { formatRupiah, groupThousands } from '@/lib/money';
import { promptRupiah } from '@/lib/prompt';
import { Card, EmptyState, IconCircle, ProgressBar, SectionHeader } from '@/ui/components';
import { AddTransactionFab } from '@/ui/Fab';
import { Icon } from '@/ui/Icon';
import { colors, MIN_TOUCH, radius, spacing, type } from '@/ui/theme';
import { ACCOUNT_KIND_ICON } from '@/features/categories/defaults';

const MASK = 'Rp ••••••';

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const d = useDashboard();
  const [hidden, setHidden] = useState(false);
  const money = (value: number, sign?: 'auto' | 'always') => (hidden ? MASK : formatRupiah(value, sign));

  const onAccountPress = async (row: AccountRow) => {
    if (!row.account) {
      Alert.alert(row.name, `${row.subtitle} disembunyikan dari Beranda. Pengaturan akun lengkap hadir di fase berikutnya.`);
      return;
    }
    const current = d.balances.get(row.account.id) ?? 0;
    const actual = await promptRupiah(
      `Cocokkan saldo ${row.account.name}`,
      `Saldo tercatat ${formatRupiah(current)}. Masukkan saldo asli saat ini.`,
      groupThousands(current),
    );
    if (actual === null) return;
    try {
      await reconcileAccountBalance(row.account.id, actual, current);
    } catch (e) {
      Alert.alert('Gagal menyimpan', e instanceof Error ? e.message : String(e));
    }
  };

  const onSetBudget = async () => {
    const amount = await promptRupiah(
      'Anggaran per periode',
      `Batas total pengeluaran untuk setiap periode gajian (mulai tanggal ${d.settings.payday}).`,
      d.progress ? groupThousands(d.progress.limit) : '',
    );
    if (amount === null) return;
    try {
      await setBudget(null, amount);
    } catch (e) {
      Alert.alert('Gagal menyimpan', e instanceof Error ? e.message : String(e));
    }
  };

  const budgetColor =
    d.progress?.status === 'over' || d.progress?.status === 'critical'
      ? colors.expense
      : d.progress?.status === 'warning'
        ? colors.warning
        : colors.primary;

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
        <View style={styles.header}>
          <Text style={[type.caption, { color: colors.textMuted }]}>{formatLongDate(d.today)}</Text>
          <Text style={[type.largeTitle, { color: colors.text }]} accessibilityRole="header">
            {d.settings.displayName || greeting(d.today)}
          </Text>
        </View>

        {/* Total saldo */}
        <View style={styles.hero} accessibilityLabel={`Total saldo ${hidden ? 'disembunyikan' : formatRupiah(d.total)}`}>
          <View style={styles.rowBetween}>
            <Text style={[type.caption, { color: colors.textOnDarkMuted }]}>Total saldo · {d.accountCount} akun</Text>
            <Pressable
              onPress={() => setHidden((h) => !h)}
              accessibilityRole="button"
              accessibilityLabel={hidden ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
              style={styles.eye}>
              <Icon name={hidden ? 'eye.slash' : 'eye'} size={20} color={colors.textOnDarkMuted} />
            </Pressable>
          </View>
          <Text style={styles.heroAmount}>{money(d.total)}</Text>
          <View style={styles.heroGrid}>
            <View style={styles.heroCell}>
              <Text style={[type.small, { color: colors.textOnDarkMuted }]}>Pemasukan periode ini</Text>
              <Text style={[type.bodyStrong, { color: colors.incomeOnDark }]}>{money(d.cashflow.income, 'always')}</Text>
            </View>
            <View style={styles.heroCell}>
              <Text style={[type.small, { color: colors.textOnDarkMuted }]}>Pengeluaran periode ini</Text>
              <Text style={[type.bodyStrong, { color: colors.expenseOnDark }]}>
                {money(d.cashflow.expense === 0 ? 0 : -d.cashflow.expense)}
              </Text>
            </View>
          </View>
        </View>

        {/* Aksi cepat */}
        <View style={styles.quick}>
          {(
            [
              { type: 'expense', label: 'Pengeluaran', icon: 'arrow.up.right', color: colors.expense },
              { type: 'income', label: 'Pemasukan', icon: 'arrow.down.left', color: colors.income },
              { type: 'transfer', label: 'Transfer', icon: 'arrow.left.arrow.right', color: colors.primary },
            ] as const
          ).map((q) => (
            <Pressable
              key={q.type}
              accessibilityRole="button"
              accessibilityLabel={`Tambah ${q.label.toLowerCase()}`}
              onPress={() => router.push({ pathname: '/add', params: { type: q.type } })}
              style={({ pressed }) => [styles.quickItem, pressed && { opacity: 0.6 }]}>
              <View style={styles.quickIcon}>
                <Icon name={q.icon} size={22} color={q.color} />
              </View>
              <Text style={[type.small, { color: colors.text }]}>{q.label}</Text>
            </Pressable>
          ))}
        </View>

        {/* Akun */}
        <View style={styles.section}>
          <SectionHeader title="Akun" />
          <Card>
            {d.rows.map((row, i) => (
              <Pressable
                key={row.key}
                onPress={() => onAccountPress(row)}
                accessibilityRole="button"
                accessibilityLabel={`${row.name}, ${hidden ? 'saldo disembunyikan' : formatRupiah(row.balance)}`}
                accessibilityHint={row.account ? 'Ketuk untuk mencocokkan saldo' : undefined}
                style={({ pressed }) => [styles.accountRow, i > 0 && styles.divider, pressed && { backgroundColor: colors.surfaceMuted }]}>
                <IconCircle icon={ACCOUNT_KIND_ICON[row.kind]} color={row.color} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[type.bodyStrong, { color: colors.text }]}>{row.name}</Text>
                  <Text style={[type.caption, { color: colors.textMuted }]} numberOfLines={1}>
                    {row.subtitle}
                  </Text>
                </View>
                <Text style={[type.bodyStrong, styles.num, { color: row.balance < 0 ? colors.expense : colors.text }]}>
                  {money(row.balance)}
                </Text>
              </Pressable>
            ))}
          </Card>
        </View>

        {/* Anggaran periode gajian */}
        <Pressable onPress={onSetBudget} accessibilityRole="button" accessibilityHint="Ketuk untuk mengatur anggaran">
          <Card style={styles.budget}>
            <View style={styles.rowBetween}>
              <Text style={[type.bodyStrong, { color: colors.text }]}>Anggaran {d.period.label}</Text>
              <Icon name="chevron.right" size={14} color={colors.textMuted} />
            </View>
            {d.progress ? (
              <>
                <View style={[styles.rowBetween, { alignItems: 'baseline' }]}>
                  <Text style={[type.title, { color: d.progress.remaining < 0 ? colors.expense : colors.text }]}>
                    {money(d.progress.remaining)}
                  </Text>
                  <Text style={[type.caption, { color: colors.textMuted }]}>
                    {d.progress.remaining < 0 ? 'melewati' : 'sisa dari'} {money(d.progress.limit)}
                  </Text>
                </View>
                <ProgressBar ratio={d.progress.ratio} color={budgetColor} />
                <View style={styles.rowBetween}>
                  <Text style={[type.caption, { color: colors.textMuted }]}>
                    {d.period.daysLeft} hari lagi · aman {money(d.safeDaily)}/hari
                  </Text>
                  {d.criticalCategories > 0 ? (
                    <Text style={styles.pillWarn}>{d.criticalCategories} kategori waspada</Text>
                  ) : null}
                </View>
              </>
            ) : (
              <Text style={[type.caption, { color: colors.textMuted }]}>
                Belum ada anggaran. Ketuk untuk mengatur batas pengeluaran per periode gajian. Sisa {d.period.daysLeft} hari
                di periode ini.
              </Text>
            )}
          </Card>
        </Pressable>

        {/* Transaksi terbaru */}
        <View style={styles.section}>
          <SectionHeader title="Transaksi terbaru" action="Lihat semua" onAction={() => router.navigate('/transactions')} />
          <Card>
            {d.recent.length === 0 ? (
              <EmptyState icon="tray" title="Belum ada transaksi" body="Ketuk tombol + untuk mencatat transaksi pertama." />
            ) : (
              d.recent.map((tx, i) => <TransactionRow key={tx.id} tx={tx} lookup={d.lookup} showDivider={i > 0} meta="date" />)
            )}
          </Card>
        </View>
      </ScrollView>
      <AddTransactionFab />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, paddingBottom: 120, gap: spacing.xxl },
  header: { gap: 2 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  hero: { backgroundColor: colors.hero, borderRadius: radius.xxl, padding: spacing.xl, gap: 14 },
  heroAmount: { fontSize: 34, fontWeight: '700', letterSpacing: -0.5, color: colors.textOnDark, fontVariant: ['tabular-nums'] },
  heroGrid: { flexDirection: 'row', gap: 10 },
  heroCell: { flex: 1, backgroundColor: colors.heroInner, borderRadius: 16, padding: 12, gap: 4 },
  eye: { width: MIN_TOUCH, height: MIN_TOUCH, marginVertical: -12, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
  quick: { flexDirection: 'row', justifyContent: 'space-around' },
  quickItem: { alignItems: 'center', gap: spacing.sm, minWidth: 80 },
  quickIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  section: { gap: spacing.md },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, minHeight: 64 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  num: { fontVariant: ['tabular-nums'] },
  budget: { padding: spacing.lg, gap: spacing.md },
  pillWarn: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
});
