import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { observeTransactionsBetween } from '@/data/repositories';
import { useSettings } from '@/data/settings';
import type { Transaction } from '@/domain/types';
import { computeCashflow, spentByCategory } from '@/features/accounts/balance';
import { getPayPeriod } from '@/features/budget/period';
import { useLookup } from '@/features/transactions/useLookup';
import { useObservable } from '@/hooks/useObservable';
import { useToday } from '@/hooks/useToday';
import { formatRupiah } from '@/lib/money';
import { Card, EmptyState, IconCircle, ProgressBar } from '@/ui/components';
import { colors, spacing, type } from '@/ui/theme';

const EMPTY: Transaction[] = [];

/** Versi awal laporan: arus kas & pengeluaran per kategori periode berjalan. Grafik menyusul. */
export default function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { payday, weekendRule } = useSettings();
  const { lookup } = useLookup();
  const period = useMemo(() => getPayPeriod(today, payday, weekendRule), [today, payday, weekendRule]);
  const txs = useObservable(() => observeTransactionsBetween(period.start, period.end), [period.start.getTime(), period.end.getTime()], EMPTY);

  const cashflow = useMemo(() => computeCashflow(txs), [txs]);
  const byCategory = useMemo(
    () =>
      [...spentByCategory(txs).entries()]
        .map(([id, amount]) => ({ category: lookup.categories.get(id), amount }))
        .sort((a, b) => b.amount - a.amount),
    [txs, lookup],
  );
  const savingRate = cashflow.income > 0 ? Math.round((cashflow.net / cashflow.income) * 100) : null;

  return (
    <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
      <Text style={[type.largeTitle, { color: colors.text }]} accessibilityRole="header">
        Laporan
      </Text>
      <Text style={[type.caption, { color: colors.textMuted, marginTop: -spacing.lg }]}>
        Periode {period.label} · hari ke-{period.dayNumber} dari {period.totalDays}
      </Text>

      <Card style={styles.pad}>
        <Text style={[type.caption, { color: colors.textMuted }]}>Arus kas bersih</Text>
        <Text style={[type.title, { color: cashflow.net < 0 ? colors.expense : colors.text }]}>{formatRupiah(cashflow.net, 'always')}</Text>
        {savingRate !== null ? (
          <Text style={[type.caption, { color: savingRate >= 0 ? colors.income : colors.expense }]}>
            {savingRate >= 0 ? `Menabung ${savingRate}% dari pemasukan` : 'Pengeluaran melebihi pemasukan'}
          </Text>
        ) : null}
        <View style={styles.grid}>
          <View style={styles.cell}>
            <Text style={[type.small, { color: colors.textMuted }]}>Pemasukan</Text>
            <Text style={[type.bodyStrong, { color: colors.income }]}>{formatRupiah(cashflow.income)}</Text>
          </View>
          <View style={styles.cell}>
            <Text style={[type.small, { color: colors.textMuted }]}>Pengeluaran</Text>
            <Text style={[type.bodyStrong, { color: colors.expense }]}>{formatRupiah(cashflow.expense)}</Text>
          </View>
        </View>
      </Card>

      <Card style={styles.pad}>
        <Text style={[type.heading, { color: colors.text }]} accessibilityRole="header">
          Pengeluaran per kategori
        </Text>
        {byCategory.length === 0 ? (
          <EmptyState icon="chart.bar" title="Belum ada pengeluaran" body="Data muncul setelah Anda mencatat pengeluaran di periode ini." />
        ) : (
          byCategory.map(({ category, amount }) => {
            const ratio = cashflow.expense > 0 ? amount / cashflow.expense : 0;
            return (
              <View key={category?.id ?? 'unknown'} style={styles.catRow}>
                <IconCircle icon={category?.icon ?? 'questionmark.circle'} color={category?.color ?? colors.textMuted} size={32} />
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={styles.between}>
                    <Text style={[type.body, { color: colors.text }]}>{category?.name ?? 'Tanpa kategori'}</Text>
                    <Text style={[type.bodyStrong, { color: colors.text, fontVariant: ['tabular-nums'] }]}>{formatRupiah(amount)}</Text>
                  </View>
                  <ProgressBar ratio={ratio} color={category?.color ?? colors.textMuted} height={6} />
                  <Text style={[type.small, { color: colors.textMuted }]}>{Math.round(ratio * 100)}% dari total</Text>
                </View>
              </View>
            );
          })
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, paddingBottom: 48, gap: spacing.xl },
  pad: { padding: spacing.lg, gap: spacing.md },
  grid: { flexDirection: 'row', gap: 10 },
  cell: { flex: 1, backgroundColor: '#F7F8FA', borderRadius: 14, padding: 12, gap: 2 },
  catRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
});
