import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G } from 'react-native-svg';

import { observeTransactionsBetween } from '@/data/repositories';
import { useSettings } from '@/data/settings';
import type { Transaction } from '@/domain/types';
import { computeCashflow, spentByCategory } from '@/features/accounts/balance';
import { getPayPeriod, getPreviousPayPeriod, isInPeriod, periodKindLabel } from '@/features/budget/period';
import { categoryChanges, lastPeriods, projection, summarize } from '@/features/reports/insights';
import { TransactionRow } from '@/features/transactions/TransactionRow';
import { useLookup } from '@/features/transactions/useLookup';
import { useObservable } from '@/hooks/useObservable';
import { useToday } from '@/hooks/useToday';
import { MONTHS_SHORT } from '@/lib/date';
import { formatRupiah, formatRupiahCompact } from '@/lib/money';
import { Card, EmptyState, IconCircle } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { colors, spacing, type } from '@/ui/theme';

const EMPTY: Transaction[] = [];
const PERIODS = 6;
/** Batas mundur: 10 tahun (120 bulan) — cukup untuk riwayat pribadi tanpa membebani perangkat. */
const MAX_BACK = 120;
const R = 60;
const C = 2 * Math.PI * R;

export default function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { payday, weekendRule } = useSettings();
  const { lookup } = useLookup();
  const [offset, setOffset] = useState(0);
  /** Kategori yang sedang dibuka rinciannya. */
  const [openCat, setOpenCat] = useState<string | null>(null);

  const current = useMemo(() => getPayPeriod(today, payday, weekendRule), [today, payday, weekendRule]);
  const selected = useMemo(() => {
    let p = current;
    for (let i = 0; i > offset; i--) p = getPreviousPayPeriod(p, payday, weekendRule);
    return p;
  }, [current, offset, payday, weekendRule]);
  // Grafik: 6 periode yang berakhir di periode terpilih, jadi bisa ditelusuri mundur tanpa batas.
  const periods = useMemo(() => lastPeriods(selected, PERIODS, payday, weekendRule), [selected, payday, weekendRule]);
  const previous = useMemo(() => getPreviousPayPeriod(selected, payday, weekendRule), [selected, payday, weekendRule]);

  // Satu query untuk seluruh rentang grafik + periode pembanding.
  const rangeStart = useMemo(() => getPreviousPayPeriod(periods[0], payday, weekendRule).start, [periods, payday, weekendRule]);
  const txs = useObservable(() => observeTransactionsBetween(rangeStart, selected.end), [rangeStart.getTime(), selected.end.getTime()], EMPTY);

  const inSelected = useMemo(() => txs.filter((t) => isInPeriod(t.occurredAt, selected)), [txs, selected]);
  const cashflow = useMemo(() => computeCashflow(inSelected), [inSelected]);
  const summaries = useMemo(() => summarize(periods, txs), [periods, txs]);
  const byCategory = useMemo(
    () =>
      [...spentByCategory(inSelected).entries()]
        .map(([id, amount]) => ({ id, category: lookup.categories.get(id), amount }))
        .sort((a, b) => b.amount - a.amount),
    [inSelected, lookup],
  );
  const changes = useMemo(() => categoryChanges(txs, selected, previous), [txs, selected, previous]);
  const isCurrent = offset === 0;
  const proj = projection(cashflow.expense, selected);
  const savingRate = cashflow.income > 0 ? Math.round((cashflow.net / cashflow.income) * 100) : null;
  const topIncrease = changes.find((c) => c.changeRatio !== null && c.changeRatio >= 0.15 && c.current - c.previous >= 50_000);

  // Donat: 5 kategori terbesar + "lainnya".
  const top = byCategory.slice(0, 5);
  const rest = byCategory.slice(5).reduce((s, x) => s + x.amount, 0);
  const slices = [...top.map((x) => ({ key: x.id, color: x.category?.color ?? colors.textMuted, amount: x.amount })), ...(rest > 0 ? [{ key: 'rest', color: '#94A3B8', amount: rest }] : [])];
  let acc = 0;

  const maxBar = Math.max(1, ...summaries.flatMap((s) => [s.cashflow.income, s.cashflow.expense]));
  const BAR_H = 130;

  return (
    <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
      <Text style={[type.largeTitle, { color: colors.text }]} accessibilityRole="header">
        Laporan
      </Text>

      <View style={styles.periodRow}>
        <Pressable onPress={() => setOffset((o) => Math.max(-MAX_BACK, o - 1))} disabled={offset <= -MAX_BACK} accessibilityRole="button" accessibilityLabel="Periode sebelumnya" style={styles.arrow}>
          <Icon name="chevron.left" size={18} color={offset <= -MAX_BACK ? colors.border : colors.text} />
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Text style={[type.bodyStrong, { color: colors.text }]}>{selected.label}</Text>
          <Text style={[type.small, { color: colors.textMuted }]}>{isCurrent ? `Hari ke-${selected.dayNumber} dari ${selected.totalDays}` : periodKindLabel(selected)}</Text>
        </View>
        <Pressable onPress={() => setOffset((o) => Math.min(0, o + 1))} disabled={isCurrent} accessibilityRole="button" accessibilityLabel="Periode berikutnya" style={styles.arrow}>
          <Icon name="chevron.right" size={18} color={isCurrent ? colors.border : colors.text} />
        </Pressable>
      </View>

      <Card style={styles.pad}>
        <View style={styles.between}>
          <Text style={[type.caption, { color: colors.textMuted }]}>Arus kas bersih</Text>
          {savingRate !== null ? (
            <Text style={[styles.badge, { color: savingRate >= 0 ? '#166534' : colors.danger, backgroundColor: savingRate >= 0 ? '#DCFCE7' : colors.dangerSoft }]}>
              {savingRate >= 0 ? `Menabung ${savingRate}%` : 'Defisit'}
            </Text>
          ) : null}
        </View>
        <Text style={[type.title, { color: cashflow.net < 0 ? colors.expense : colors.text }]}>{formatRupiah(cashflow.net, 'always')}</Text>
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
          <EmptyState icon="chart.pie.fill" title="Belum ada pengeluaran" body="Data muncul setelah Anda mencatat pengeluaran di periode ini." />
        ) : (
          <>
            <View
              style={styles.donutWrap}
              accessible
              accessibilityRole="image"
              accessibilityLabel={`Diagram pengeluaran: ${top.map((x) => `${x.category?.name ?? 'Tanpa kategori'} ${Math.round((x.amount / cashflow.expense) * 100)} persen`).join(', ')}`}>
              <Svg width={170} height={170} viewBox="0 0 160 160">
                <G rotation={-90} origin="80, 80">
                  {slices.map((s) => {
                    const len = (s.amount / cashflow.expense) * C;
                    const el = <Circle key={s.key} cx={80} cy={80} r={R} stroke={s.color} strokeWidth={22} fill="none" strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`} strokeDashoffset={-acc} />;
                    acc += len;
                    return el;
                  })}
                </G>
              </Svg>
              <View style={styles.donutLabel}>
                <Text style={[type.small, { color: colors.textMuted }]}>Total</Text>
                <Text style={[type.heading, { color: colors.text }]}>{formatRupiahCompact(cashflow.expense)}</Text>
              </View>
            </View>
            {byCategory.map(({ id, category, amount }) => {
              const ch = changes.find((c) => c.categoryId === id);
              const open = openCat === id;
              // Rincian: transaksi kategori ini di periode terpilih, terbesar dulu.
              const items = open ? inSelected.filter((t) => t.type === 'expense' && t.categoryId === id).sort((a, b) => b.amount - a.amount) : [];
              return (
                <View key={id}>
                  <Pressable
                    onPress={() => setOpenCat(open ? null : id)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                    accessibilityHint="Ketuk untuk melihat rincian transaksi"
                    style={({ pressed }) => [styles.legend, pressed && { opacity: 0.6 }]}>
                    <IconCircle icon={category?.icon ?? 'questionmark.circle'} color={category?.color ?? colors.textMuted} size={30} />
                    <Text style={[type.body, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                      {category?.name ?? 'Tanpa kategori'}
                    </Text>
                    {ch?.changeRatio != null && Math.abs(ch.changeRatio) >= 0.1 ? (
                      <Text style={[type.small, { color: ch.changeRatio > 0 ? colors.expense : colors.income }]}>
                        {ch.changeRatio > 0 ? '▲' : '▼'} {Math.round(Math.abs(ch.changeRatio) * 100)}%
                      </Text>
                    ) : null}
                    <Text style={[type.small, { color: colors.textMuted, width: 36, textAlign: 'right' }]}>{Math.round((amount / cashflow.expense) * 100)}%</Text>
                    <Text style={[type.caption, { color: colors.text, fontWeight: '600', width: 96, textAlign: 'right', fontVariant: ['tabular-nums'] }]}>{formatRupiah(amount)}</Text>
                    <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
                      <Icon name="chevron.right" size={12} color={colors.textMuted} />
                    </View>
                  </Pressable>
                  {open ? (
                    <View style={styles.detail}>
                      <Text style={[type.small, { color: colors.textMuted, paddingHorizontal: spacing.md, paddingTop: spacing.sm }]}>
                        {items.length} transaksi · terbesar di atas · ketuk untuk mengubah
                      </Text>
                      {items.map((tx, i) => (
                        <TransactionRow key={tx.id} tx={tx} lookup={lookup} showDivider={i > 0} meta="date" onPress={(t) => router.push({ pathname: '/add', params: { id: t.id } })} />
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
            <Text style={[type.small, { color: colors.textMuted }]}>Ketuk kategori untuk melihat isinya. ▲▼ dibanding periode lalu pada hari yang sama.</Text>
          </>
        )}
      </Card>

      <Card style={styles.pad}>
        <View style={styles.between}>
          <Text style={[type.heading, { color: colors.text }]} accessibilityRole="header">
            {selected.isCalendarMonth ? `${PERIODS} bulan` : `${PERIODS} periode`} {isCurrent ? 'terakhir' : 's.d. ' + selected.label}
          </Text>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Legend color={colors.primary} label="Masuk" />
            <Legend color="#EA580C" label="Keluar" />
          </View>
        </View>
        <View
          style={[styles.bars, { height: BAR_H + 4 }]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={summaries.map((s) => `${s.period.label}: masuk ${formatRupiahCompact(s.cashflow.income)}, keluar ${formatRupiahCompact(s.cashflow.expense)}`).join('; ')}>
          {summaries.map((s, i) => {
            const active = i === PERIODS - 1;
            return (
              <Pressable key={s.period.label} onPress={() => setOffset((o) => o + i - (PERIODS - 1))} style={styles.barGroup} accessibilityRole="button" accessibilityLabel={`Pilih periode ${s.period.label}`}>
                <View style={[styles.bar, { height: Math.max(2, (s.cashflow.income / maxBar) * BAR_H), backgroundColor: colors.primary, opacity: active ? 1 : 0.45 }]} />
                <View style={[styles.bar, { height: Math.max(2, (s.cashflow.expense / maxBar) * BAR_H), backgroundColor: '#EA580C', opacity: active ? 1 : 0.45 }]} />
              </Pressable>
            );
          })}
        </View>
        <View style={styles.barLabels}>
          {summaries.map((s, i) => (
            <Text key={s.period.label} style={[type.small, { flex: 1, textAlign: 'center', color: i === PERIODS - 1 ? colors.text : colors.textMuted, fontWeight: i === PERIODS - 1 ? '700' : '500' }]}>
              {/* Bulan kalender: bulan awal; periode gajian: bulan akhir (periode 25 Mei–24 Jun ≈ "Jun"). */}
              {MONTHS_SHORT[(s.period.isCalendarMonth ? s.period.start : s.period.lastDay).getMonth()]}
            </Text>
          ))}
        </View>
      </Card>

      <View style={{ gap: spacing.sm }}>
        <Text style={[type.heading, { color: colors.text }]} accessibilityRole="header">
          Catatan
        </Text>
        {isCurrent && cashflow.expense > 0 ? (
          <Insight icon="chart.line.uptrend.xyaxis" color={colors.primary}>
            Rata-rata {formatRupiah(proj.perDay)}/hari. Dengan laju ini, total pengeluaran periode ini sekitar <Text style={{ fontWeight: '700' }}>{formatRupiah(proj.projected)}</Text>.
          </Insight>
        ) : null}
        {topIncrease ? (
          <Insight icon="exclamationmark.triangle.fill" color={colors.expense}>
            {lookup.categories.get(topIncrease.categoryId)?.name ?? 'Satu kategori'} naik <Text style={{ fontWeight: '700' }}>{Math.round((topIncrease.changeRatio ?? 0) * 100)}%</Text> dibanding periode lalu pada hari yang sama ({formatRupiah(topIncrease.previous)} → {formatRupiah(topIncrease.current)}).
          </Insight>
        ) : null}
        {byCategory[0] ? (
          <Insight icon={byCategory[0].category?.icon ?? 'tag.fill'} color={byCategory[0].category?.color ?? colors.textMuted}>
            Pengeluaran terbesar: <Text style={{ fontWeight: '700' }}>{byCategory[0].category?.name ?? 'Tanpa kategori'}</Text> ({Math.round((byCategory[0].amount / cashflow.expense) * 100)}% dari total).
          </Insight>
        ) : null}
        {cashflow.expense === 0 && cashflow.income === 0 ? <Text style={[type.caption, { color: colors.textMuted }]}>Belum ada data untuk periode ini.</Text> : null}
      </View>
    </ScrollView>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: color }} />
      <Text style={[type.small, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

function Insight({ icon, color, children }: { icon: string; color: string; children: React.ReactNode }) {
  return (
    <Card style={styles.insight}>
      <IconCircle icon={icon} color={color} size={34} />
      <Text style={[type.caption, { color: colors.text, flex: 1, lineHeight: 19 }]}>{children}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, paddingBottom: 48, gap: spacing.xl },
  periodRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: 18, paddingHorizontal: 4, marginTop: -spacing.sm },
  arrow: { width: 44, height: 52, alignItems: 'center', justifyContent: 'center' },
  pad: { padding: spacing.lg, gap: spacing.md },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  badge: { fontSize: 12, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  grid: { flexDirection: 'row', gap: 10 },
  cell: { flex: 1, backgroundColor: '#F7F8FA', borderRadius: 14, padding: 12, gap: 2 },
  donutWrap: { alignItems: 'center', justifyContent: 'center', height: 176 },
  donutLabel: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  detail: { marginTop: spacing.xs, marginBottom: spacing.sm, borderRadius: 14, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', borderBottomWidth: 1, borderBottomColor: colors.border },
  barGroup: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 3, height: '100%' },
  bar: { width: 12, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barLabels: { flexDirection: 'row', marginTop: -spacing.xs },
  insight: { flexDirection: 'row', gap: 12, padding: 14, alignItems: 'flex-start' },
});
