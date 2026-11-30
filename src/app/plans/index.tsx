import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { depositGoal, observeBills, observeGoals, payBill } from '@/data/repositories';
import type { Bill, Goal } from '@/domain/types';
import { describeDue, sortedBillStates, unpaidTotal, type BillState } from '@/features/plans/bills';
import { goalProgress } from '@/features/plans/goals';
import { useLookup } from '@/features/transactions/useLookup';
import { useObservable } from '@/hooks/useObservable';
import { useToday } from '@/hooks/useToday';
import { MONTHS_SHORT } from '@/lib/date';
import { formatRupiah, formatRupiahCompact } from '@/lib/money';
import { promptRupiah } from '@/lib/prompt';
import { Card, EmptyState, IconCircle, ProgressBar } from '@/ui/components';
import { GroupTitle, HeaderAction, ScreenHeader } from '@/ui/form';
import { colors, spacing, type } from '@/ui/theme';

const EMPTY_BILLS: Bill[] = [];
const EMPTY_GOALS: Goal[] = [];

const TONE: Record<BillState['status'], { bg: string; fg: string; sub: string }> = {
  paid: { bg: '#F1F5F9', fg: '#64748B', sub: colors.textMuted },
  overdue: { bg: colors.dangerSoft, fg: colors.danger, sub: colors.danger },
  'due-today': { bg: colors.dangerSoft, fg: colors.danger, sub: colors.danger },
  soon: { bg: colors.warningSoft, fg: '#92400E', sub: colors.warning },
  upcoming: { bg: colors.primarySoft, fg: colors.primaryPressed, sub: colors.textMuted },
};

export default function PlansScreen() {
  const today = useToday();
  const { lookup } = useLookup();
  const bills = useObservable(observeBills, [], EMPTY_BILLS);
  const goals = useObservable(observeGoals, [], EMPTY_GOALS);
  const states = useMemo(() => sortedBillStates(bills, today), [bills, today]);
  const inactive = bills.filter((b) => !b.isActive);

  const onPay = (s: BillState) =>
    Alert.alert(`Tandai ${s.bill.name} lunas?`, `Pengeluaran ${formatRupiah(s.bill.amount)} dari ${lookup.accounts.get(s.bill.accountId)?.name ?? 'akun'} akan dicatat hari ini.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Tandai lunas',
        onPress: () =>
          payBill(s.bill.id)
            .then(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
            .catch((e) => Alert.alert('Gagal', String(e))),
      },
    ]);

  const onDeposit = async (g: Goal, withdraw = false) => {
    const amount = await promptRupiah(withdraw ? `Tarik dari ${g.name}` : `Setor ke ${g.name}`, withdraw ? 'Nominal yang diambil dari target.' : 'Nominal yang disisihkan untuk target ini.');
    if (!amount) return;
    depositGoal(g.id, withdraw ? -amount : amount).catch((e) => Alert.alert('Gagal', e instanceof Error ? e.message : String(e)));
  };

  return (
    <View style={styles.root}>
      <ScreenHeader title="Tagihan & Target" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.sectionHead}>
          <GroupTitle>Tagihan berulang</GroupTitle>
          <HeaderAction icon="plus" label="Tambah tagihan" onPress={() => router.push('/plans/bill')} />
        </View>
        {states.length > 0 ? <Text style={[type.caption, { color: colors.textMuted, marginTop: -spacing.md }]}>Belum dibayar bulan ini: {formatRupiah(unpaidTotal(states))}</Text> : null}
        <Card>
          {states.length === 0 ? (
            <EmptyState icon="calendar" title="Belum ada tagihan" body="Tambahkan tagihan bulanan seperti internet, listrik, BPJS, atau cicilan." />
          ) : (
            states.map((s, i) => {
              const t = TONE[s.status];
              return (
                <Pressable
                  key={s.bill.id}
                  onPress={() => router.push({ pathname: '/plans/bill', params: { id: s.bill.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={`${s.bill.name}, ${formatRupiah(s.bill.amount)}, ${describeDue(s)}`}
                  style={({ pressed }) => [styles.billRow, i > 0 && styles.divider, pressed && { backgroundColor: colors.surfaceMuted }]}>
                  <View style={[styles.date, { backgroundColor: t.bg }]}>
                    <Text style={[styles.dateMonth, { color: t.fg }]}>{MONTHS_SHORT[s.dueDate.getMonth()].toUpperCase()}</Text>
                    <Text style={[styles.dateDay, { color: t.fg }]}>{s.dueDate.getDate()}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={[type.body, { color: colors.text, fontWeight: '500' }]} numberOfLines={1}>
                      {s.bill.name}
                    </Text>
                    <Text style={[type.caption, { color: t.sub, fontWeight: s.status === 'upcoming' || s.status === 'paid' ? '400' : '600' }]}>
                      {describeDue(s)} · {lookup.accounts.get(s.bill.accountId)?.name ?? '—'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={[type.bodyStrong, { color: colors.text, fontVariant: ['tabular-nums'] }]}>{formatRupiahCompact(s.bill.amount)}</Text>
                    {s.status === 'paid' ? (
                      <Text style={[type.small, { color: colors.income }]}>Lunas</Text>
                    ) : (
                      <Pressable onPress={() => onPay(s)} accessibilityRole="button" accessibilityLabel={`Tandai ${s.bill.name} lunas`} hitSlop={8} style={styles.payBtn}>
                        <Text style={[type.small, { color: colors.primary, fontWeight: '600' }]}>Tandai lunas</Text>
                      </Pressable>
                    )}
                  </View>
                </Pressable>
              );
            })
          )}
        </Card>
        {inactive.length > 0 ? (
          <Text style={[type.caption, { color: colors.textMuted }]}>{inactive.length} tagihan nonaktif disembunyikan. Buka tagihan untuk mengaktifkan lagi.</Text>
        ) : null}

        <View style={styles.sectionHead}>
          <GroupTitle>Target tabungan</GroupTitle>
          <HeaderAction icon="plus" label="Tambah target" onPress={() => router.push('/plans/goal')} />
        </View>
        {goals.length === 0 ? (
          <Card>
            <EmptyState icon="target" title="Belum ada target" body="Mis. dana darurat, liburan, atau DP rumah. Arus menghitung setoran per bulannya." />
          </Card>
        ) : (
          goals.map((g) => {
            const p = goalProgress(g, today);
            return (
              <Card key={g.id} style={styles.goal}>
                <Pressable onPress={() => router.push({ pathname: '/plans/goal', params: { id: g.id } })} accessibilityRole="button" style={styles.goalHead}>
                  <IconCircle icon={p.done ? 'checkmark.circle.fill' : 'target'} color={g.color} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[type.bodyStrong, { color: colors.text }]}>{g.name}</Text>
                    <Text style={[type.caption, { color: colors.textMuted }]}>
                      {g.deadline ? `Target ${MONTHS_SHORT[new Date(g.deadline).getMonth()]} ${new Date(g.deadline).getFullYear()}` : 'Tanpa tenggat'}
                    </Text>
                  </View>
                  <Text style={[type.heading, { color: colors.text }]}>{Math.round(p.ratio * 100)}%</Text>
                </Pressable>
                <ProgressBar ratio={p.ratio} color={g.color} />
                <View style={styles.between}>
                  <Text style={[type.caption, { color: colors.textMuted }]}>
                    <Text style={{ color: colors.text, fontWeight: '600' }}>{formatRupiahCompact(g.saved)}</Text> / {formatRupiahCompact(g.target)}
                  </Text>
                  <Text style={[type.caption, { color: colors.textMuted }]}>
                    {p.done ? 'Tercapai' : p.perMonth !== null ? `${formatRupiah(p.perMonth)}/bln` : `kurang ${formatRupiahCompact(p.remaining)}`}
                  </Text>
                </View>
                <View style={styles.goalActions}>
                  <Pressable onPress={() => onDeposit(g)} accessibilityRole="button" style={[styles.goalBtn, { flex: 2 }]}>
                    <Text style={[type.caption, { color: colors.text, fontWeight: '600' }]}>Setor</Text>
                  </Pressable>
                  <Pressable onPress={() => onDeposit(g, true)} accessibilityRole="button" style={[styles.goalBtn, { flex: 1 }]} disabled={g.saved <= 0}>
                    <Text style={[type.caption, { color: g.saved > 0 ? colors.text : colors.border, fontWeight: '600' }]}>Tarik</Text>
                  </Pressable>
                </View>
              </Card>
            );
          })
        )}
        <Text style={[type.caption, { color: colors.textMuted, textAlign: 'center' }]}>
          Setoran target adalah pencatatan; saldo akun tidak berubah. Pindahkan uangnya dengan transaksi Transfer bila disimpan di rekening terpisah.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, paddingTop: spacing.sm, gap: spacing.lg, paddingBottom: 48 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: -spacing.sm },
  billRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: spacing.lg },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  date: { width: 46, borderRadius: 12, alignItems: 'center', paddingVertical: 6 },
  dateMonth: { fontSize: 11, fontWeight: '600' },
  dateDay: { fontSize: 18, fontWeight: '700' },
  payBtn: { borderWidth: 1, borderColor: colors.primary, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  goal: { padding: spacing.lg, gap: spacing.md },
  goalHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  goalActions: { flexDirection: 'row', gap: spacing.sm },
  goalBtn: { height: 44, borderRadius: 12, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
});
