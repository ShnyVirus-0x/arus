import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { observeBudgets, observeTransactionsBetween, removeBudget, setBudget } from '@/data/repositories';
import { useSettings } from '@/data/settings';
import type { Budget, Category, Transaction } from '@/domain/types';
import { spentByCategory } from '@/features/accounts/balance';
import { budgetProgress, safeDailySpend, type BudgetProgress } from '@/features/budget/budgetMath';
import { getPayPeriod } from '@/features/budget/period';
import { useLookup } from '@/features/transactions/useLookup';
import { useObservable } from '@/hooks/useObservable';
import { useToday } from '@/hooks/useToday';
import { formatRupiah, groupThousands } from '@/lib/money';
import { promptRupiah } from '@/lib/prompt';
import { Card, IconCircle, ProgressBar } from '@/ui/components';
import { GroupTitle, ScreenHeader } from '@/ui/form';
import { colors, spacing, type } from '@/ui/theme';
import { showActionSheet, showAlert } from '@/ui/dialog';

const EMPTY_TX: Transaction[] = [];
const EMPTY_B: Budget[] = [];

const STATUS: Record<BudgetProgress['status'], { label: string; fg: string; bg: string; bar: string }> = {
  safe: { label: 'Aman', fg: colors.primaryPressed, bg: colors.primarySoft, bar: colors.primary },
  warning: { label: 'Waspada', fg: '#92400E', bg: colors.warningSoft, bar: '#D97706' },
  critical: { label: 'Hampir habis', fg: colors.danger, bg: colors.dangerSoft, bar: colors.expense },
  over: { label: 'Terlewati', fg: colors.danger, bg: colors.dangerSoft, bar: colors.expense },
};

export default function BudgetsScreen() {
  const today = useToday();
  const { payday, weekendRule } = useSettings();
  const { categories } = useLookup();
  const period = useMemo(() => getPayPeriod(today, payday, weekendRule), [today, payday, weekendRule]);
  const txs = useObservable(() => observeTransactionsBetween(period.start, period.end), [period.start.getTime(), period.end.getTime()], EMPTY_TX);
  const budgets = useObservable(observeBudgets, [], EMPTY_B);

  const spent = useMemo(() => spentByCategory(txs), [txs]);
  const totalSpent = useMemo(() => txs.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0), [txs]);
  const total = budgets.find((b) => b.categoryId === null);
  const totalProgress = total ? budgetProgress(total.amount, totalSpent) : null;
  const expenseCats = categories.filter((c) => c.type === 'expense');
  const budgetOf = (c: Category) => budgets.find((b) => b.categoryId === c.id);
  const allocated = budgets.filter((b) => b.categoryId).reduce((s, b) => s + b.amount, 0);

  const edit = async (categoryId: string | null, name: string, current?: number) => {
    const run = async () => {
      const amount = await promptRupiah(`Anggaran ${name}`, `Batas per periode gajian (mulai tgl ${payday}).`, current ? groupThousands(current) : '');
      if (amount === null) return;
      await setBudget(categoryId, amount).catch((e) => showAlert('Gagal menyimpan', e instanceof Error ? e.message : String(e)));
    };
    if (!current) return run();
    showActionSheet(
      { title: name, options: ['Ubah anggaran', 'Hapus anggaran', 'Batal'], destructiveButtonIndex: 1, cancelButtonIndex: 2 },
      (i) => {
        if (i === 0) run();
        if (i === 1) removeBudget(categoryId);
      },
    );
  };

  const circumference = 2 * Math.PI * 46;
  const ratio = Math.min(1, totalProgress?.ratio ?? 0);

  return (
    <View style={styles.root}>
      <ScreenHeader title={`Anggaran ${period.label}`} />
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable onPress={() => edit(null, 'total', total?.amount)} accessibilityRole="button" accessibilityHint="Ketuk untuk mengatur anggaran total">
          <Card style={styles.summary}>
            <View style={{ width: 112, height: 112 }}>
              <Svg width={112} height={112} viewBox="0 0 112 112">
                <Circle cx={56} cy={56} r={46} stroke={colors.border} strokeWidth={12} fill="none" />
                <Circle
                  cx={56}
                  cy={56}
                  r={46}
                  stroke={totalProgress ? STATUS[totalProgress.status].bar : colors.border}
                  strokeWidth={12}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={`${circumference * ratio} ${circumference}`}
                  transform="rotate(-90 56 56)"
                />
              </Svg>
              <View style={styles.ringLabel}>
                <Text style={[type.title, { color: colors.text }]}>{totalProgress ? `${Math.round(totalProgress.ratio * 100)}%` : '—'}</Text>
                <Text style={[type.small, { color: colors.textMuted }]}>terpakai</Text>
              </View>
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              {totalProgress ? (
                <>
                  <View>
                    <Text style={[type.small, { color: colors.textMuted }]}>{totalProgress.remaining < 0 ? 'Melewati batas' : 'Sisa'}</Text>
                    <Text style={[type.title, { color: totalProgress.remaining < 0 ? colors.expense : colors.text }]}>{formatRupiah(Math.abs(totalProgress.remaining))}</Text>
                  </View>
                  <View>
                    <Text style={[type.small, { color: colors.textMuted }]}>Batas aman per hari</Text>
                    <Text style={[type.bodyStrong, { color: colors.text }]}>
                      {formatRupiah(safeDailySpend(totalProgress.remaining, period.daysLeft))} · {period.daysLeft} hari lagi
                    </Text>
                  </View>
                </>
              ) : (
                <Text style={[type.caption, { color: colors.textMuted }]}>Ketuk untuk mengatur anggaran total per periode gajian.</Text>
              )}
            </View>
          </Card>
        </Pressable>

        {total && allocated > total.amount ? (
          <View style={styles.warn}>
            <Text style={[type.caption, { color: colors.danger }]}>
              Total anggaran kategori ({formatRupiah(allocated)}) melebihi anggaran total ({formatRupiah(total.amount)}).
            </Text>
          </View>
        ) : null}

        <View style={{ gap: spacing.sm }}>
          <GroupTitle>Per kategori</GroupTitle>
          <Card>
            {expenseCats.map((c, i) => {
              const b = budgetOf(c);
              const used = spent.get(c.id) ?? 0;
              const p = b ? budgetProgress(b.amount, used) : null;
              const s = p ? STATUS[p.status] : null;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => edit(c.id, c.name, b?.amount)}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.name}, terpakai ${formatRupiah(used)}${b ? ` dari ${formatRupiah(b.amount)}` : ', belum ada anggaran'}`}
                  style={({ pressed }) => [styles.catRow, i > 0 && styles.divider, pressed && { backgroundColor: colors.surfaceMuted }]}>
                  <View style={styles.catHead}>
                    <IconCircle icon={c.icon} color={c.color} size={32} />
                    <Text style={[type.body, { color: colors.text, fontWeight: '500', flex: 1 }]}>{c.name}</Text>
                    {s ? (
                      <Text style={[styles.badge, { color: s.fg, backgroundColor: s.bg }]}>{s.label}</Text>
                    ) : (
                      <Text style={[type.caption, { color: colors.primary, fontWeight: '600' }]}>Atur</Text>
                    )}
                  </View>
                  {p && s ? (
                    <>
                      <ProgressBar ratio={p.ratio} color={s.bar} height={6} />
                      <View style={styles.between}>
                        <Text style={[type.caption, { color: colors.textMuted }]}>
                          {formatRupiah(used)} dari {formatRupiah(p.limit)}
                        </Text>
                        <Text style={[type.caption, { color: p.remaining < 0 ? colors.expense : colors.textMuted }]}>
                          {p.remaining < 0 ? `lebih ${formatRupiah(-p.remaining)}` : `sisa ${formatRupiah(p.remaining)}`}
                        </Text>
                      </View>
                    </>
                  ) : used > 0 ? (
                    <Text style={[type.caption, { color: colors.textMuted }]}>Terpakai {formatRupiah(used)} periode ini</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </Card>
        </View>
        <Text style={[type.caption, { color: colors.textMuted, textAlign: 'center' }]}>Ketuk kategori untuk mengatur batasnya. Anggaran berlaku untuk setiap periode gajian.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, paddingTop: spacing.sm, gap: spacing.xl, paddingBottom: 48 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg },
  ringLabel: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  warn: { backgroundColor: colors.dangerSoft, borderRadius: 14, padding: 12 },
  catRow: { padding: spacing.lg, gap: 8 },
  catHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  badge: { fontSize: 12, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
});
