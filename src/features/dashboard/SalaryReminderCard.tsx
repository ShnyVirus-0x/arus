import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { createTransaction, kvGet, kvSet } from '@/data/repositories';
import type { Account, Transaction, WeekendRule } from '@/domain/types';
import { haptic } from '@/lib/haptics';
import { formatShortDate } from '@/lib/date';
import { formatRupiah } from '@/lib/money';
import { Card, IconCircle } from '@/ui/components';
import { showAlert } from '@/ui/dialog';
import { Icon } from '@/ui/Icon';
import { colors, radius, spacing, type } from '@/ui/theme';

import { getSalaryReminder } from './salaryReminder';

const DISMISS_KEY = 'salaryReminder.dismissed';

interface Props {
  transactions: readonly Transaction[];
  salaryCategoryId: string | null;
  salaryDay: number;
  weekendRule: WeekendRule;
  today: Date;
  accounts: ReadonlyMap<string, Account>;
  hidden: boolean;
}

/** Kartu "Gaji sudah masuk?" di Beranda. Hilang sendiri setelah gaji periode ini tercatat. */
export function SalaryReminderCard({ transactions, salaryCategoryId, salaryDay, weekendRule, today, accounts, hidden }: Props) {
  const [dismissed, setDismissed] = useState<string | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    kvGet<string>(DISMISS_KEY)
      .then((v) => alive && setDismissed(typeof v === 'string' ? v : null))
      .catch(() => alive && setDismissed(null));
    return () => {
      alive = false;
    };
  }, []);

  if (dismissed === undefined) return null; // tunggu status agar kartu tidak berkedip
  const reminder = getSalaryReminder(transactions, salaryCategoryId, salaryDay, weekendRule, today, dismissed);
  if (!reminder) return null;

  const account = reminder.accountId ? accounts.get(reminder.accountId) : undefined;
  const canQuickSave = reminder.amount !== null && !!account && !account.isArchived;
  const money = (v: number) => (hidden ? 'Rp ••••••' : formatRupiah(v));

  const openForm = () =>
    router.push({
      pathname: '/add',
      params: {
        type: 'income',
        categoryId: reminder.categoryId,
        accountId: canQuickSave ? reminder.accountId! : '',
        amount: reminder.amount ? String(reminder.amount) : '',
        at: String(reminder.occurredAt),
      },
    });

  const quickSave = async () => {
    if (!canQuickSave || saving) return;
    setSaving(true);
    try {
      await createTransaction({
        type: 'income',
        amount: reminder.amount!,
        accountId: account!.id,
        categoryId: reminder.categoryId,
        note: 'Gaji',
        occurredAt: reminder.occurredAt,
      });
      haptic.success(); // kartu hilang otomatis karena gaji periode ini sudah tercatat
    } catch (e) {
      haptic.error();
      showAlert('Gagal mencatat gaji', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const dismiss = () => {
    setDismissed(reminder.periodKey);
    kvSet(DISMISS_KEY, reminder.periodKey).catch(() => undefined);
  };

  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <IconCircle icon="briefcase.fill" color={colors.income} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.bodyStrong, { color: colors.text }]}>Gaji {formatShortDate(reminder.salaryDate)} sudah masuk?</Text>
          <Text style={[type.caption, { color: colors.textMuted, lineHeight: 18 }]}>
            {canQuickSave
              ? `Sama seperti terakhir: ${money(reminder.amount!)} ke ${account!.name}.`
              : 'Catat gaji supaya pemasukan & sisa uang periode ini akurat.'}
          </Text>
        </View>
        <Pressable onPress={dismiss} accessibilityRole="button" accessibilityLabel="Sembunyikan pengingat gaji untuk periode ini" hitSlop={10} style={styles.close}>
          <Icon name="xmark" size={14} color={colors.textMuted} />
        </Pressable>
      </View>
      <View style={styles.actions}>
        {canQuickSave ? (
          <>
            <Pressable
              onPress={quickSave}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={`Catat gaji ${formatRupiah(reminder.amount!)} ke ${account!.name}`}
              style={({ pressed }) => [styles.primary, (pressed || saving) && { opacity: 0.7 }]}>
              <Text style={[type.caption, { color: colors.textOnDark, fontWeight: '700' }]}>{saving ? 'Menyimpan…' : 'Ya, catat'}</Text>
            </Pressable>
            <Pressable onPress={openForm} accessibilityRole="button" style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.7 }]}>
              <Text style={[type.caption, { color: colors.text, fontWeight: '600' }]}>Nominal/akun beda</Text>
            </Pressable>
          </>
        ) : (
          <Pressable onPress={openForm} accessibilityRole="button" style={({ pressed }) => [styles.primary, pressed && { opacity: 0.7 }]}>
            <Text style={[type.caption, { color: colors.textOnDark, fontWeight: '700' }]}>Catat gaji</Text>
          </Pressable>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, borderWidth: 1, borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  close: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  actions: { flexDirection: 'row', gap: spacing.sm },
  primary: { flex: 1, minHeight: 44, borderRadius: radius.md, backgroundColor: colors.income, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  secondary: { flex: 1, minHeight: 44, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
});
