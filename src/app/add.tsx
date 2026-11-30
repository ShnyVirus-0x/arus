import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { createTransaction, ValidationError } from '@/data/repositories';
import type { TransactionType } from '@/domain/types';
import { applyKey, digitsToAmount, type KeypadKey } from '@/features/transactions/amountInput';
import { useLookup } from '@/features/transactions/useLookup';
import { addDays, formatShortDate, formatTime } from '@/lib/date';
import { formatRupiah } from '@/lib/money';
import { Icon } from '@/ui/Icon';
import { colors, MIN_TOUCH, radius, spacing, tint, type } from '@/ui/theme';

const TYPES: { id: TransactionType; label: string; color: string }[] = [
  { id: 'expense', label: 'Pengeluaran', color: colors.expense },
  { id: 'income', label: 'Pemasukan', color: colors.income },
  { id: 'transfer', label: 'Transfer', color: colors.primary },
];

const KEYS: KeypadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'backspace'];
const DAY_OPTIONS = [
  { offset: 0, label: 'Hari ini' },
  { offset: -1, label: 'Kemarin' },
  { offset: -2, label: '2 hari lalu' },
];

const isTxType = (v: unknown): v is TransactionType => v === 'expense' || v === 'income' || v === 'transfer';

export default function AddTransactionScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ type?: string }>();
  const { accounts, categories } = useLookup();

  const [txType, setTxType] = useState<TransactionType>(isTxType(params.type) ? params.type : 'expense');
  const [digits, setDigits] = useState('');
  // Pilihan pengguna (null = belum memilih). Nilai efektif diturunkan di bawah,
  // sehingga default selalu valid tanpa useEffect + setState berantai.
  const [pickedCategoryId, setCategoryId] = useState<string | null>(null);
  const [pickedAccountId, setAccountId] = useState<string | null>(null);
  const [pickedToAccountId, setToAccountId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [dayOffset, setDayOffset] = useState(0);
  const [saving, setSaving] = useState(false);

  const typeCategories = useMemo(
    () => categories.filter((c) => c.type === (txType === 'income' ? 'income' : 'expense')),
    [categories, txType],
  );

  const accountId =
    pickedAccountId && accounts.some((a) => a.id === pickedAccountId) ? pickedAccountId : (accounts[0]?.id ?? null);
  const categoryId =
    txType === 'transfer'
      ? null
      : typeCategories.some((c) => c.id === pickedCategoryId)
        ? pickedCategoryId
        : (typeCategories[0]?.id ?? null);
  const toAccountId =
    txType !== 'transfer'
      ? null
      : pickedToAccountId && pickedToAccountId !== accountId && accounts.some((a) => a.id === pickedToAccountId)
        ? pickedToAccountId
        : (accounts.find((a) => a.id !== accountId)?.id ?? null);

  const amount = digitsToAmount(digits);
  const meta = TYPES.find((t) => t.id === txType)!;
  const sign = txType === 'expense' ? '−' : txType === 'income' ? '+' : '';
  const occurredAt = addDays(new Date(), dayOffset);

  const onKey = (key: KeypadKey) => {
    Haptics.selectionAsync();
    setDigits((d) => applyKey(d, key));
  };

  const onSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await createTransaction({
        type: txType,
        amount,
        accountId: accountId ?? '',
        toAccountId,
        categoryId,
        note,
        occurredAt: occurredAt.getTime(),
        source: 'manual',
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(e instanceof ValidationError ? 'Periksa lagi' : 'Gagal menyimpan', e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  return (
    <View style={[styles.root, { paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Tutup" style={styles.headerBtn}>
          <Icon name="xmark" size={18} color={colors.text} />
        </Pressable>
        <Text style={[type.heading, { color: colors.text }]} accessibilityRole="header">
          Transaksi baru
        </Text>
        <View style={styles.headerBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <View style={styles.segment} accessibilityRole="tablist">
          {TYPES.map((t) => {
            const on = t.id === txType;
            return (
              <Pressable
                key={t.id}
                onPress={() => setTxType(t.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.segmentItem, on && styles.segmentOn]}>
                <Text style={[type.caption, { fontWeight: '600', color: on ? t.color : colors.textMuted }]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.amountBox} accessible accessibilityLabel={`Nominal ${formatRupiah(amount)}`} accessibilityLiveRegion="polite">
          <Text style={[type.caption, { color: colors.textMuted }]}>Nominal</Text>
          <Text style={[styles.amount, { color: amount > 0 ? meta.color : colors.textMuted }]} numberOfLines={1} adjustsFontSizeToFit>
            {sign}
            {formatRupiah(amount)}
          </Text>
        </View>

        {txType !== 'transfer' ? (
          <View style={styles.block}>
            <Text style={styles.label}>Kategori</Text>
            <View style={styles.grid}>
              {typeCategories.map((c) => {
                const on = c.id === categoryId;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setCategoryId(c.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={[styles.catItem, { borderColor: on ? colors.primary : 'transparent', backgroundColor: on ? colors.primarySoft : '#F7F8FA' }]}>
                    <Icon name={c.icon} size={22} color={c.color} />
                    <Text style={[type.small, { color: colors.text }]} numberOfLines={1}>
                      {c.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={styles.block}>
          <Text style={styles.label}>{txType === 'transfer' ? 'Dari akun' : txType === 'income' ? 'Masuk ke akun' : 'Dari akun'}</Text>
          <AccountPicker accounts={accounts} value={accountId} onChange={setAccountId} />
          {txType === 'transfer' ? (
            <>
              <Text style={[styles.label, { marginTop: spacing.sm }]}>Ke akun</Text>
              <AccountPicker accounts={accounts.filter((a) => a.id !== accountId)} value={toAccountId} onChange={setToAccountId} />
            </>
          ) : null}
        </View>

        <View style={styles.block}>
          <Text style={styles.label}>Waktu</Text>
          <View style={styles.wrap}>
            {DAY_OPTIONS.map((o) => {
              const on = o.offset === dayOffset;
              return (
                <Pressable
                  key={o.offset}
                  onPress={() => setDayOffset(o.offset)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={[styles.pill, on ? styles.pillOn : styles.pillOff]}>
                  <Text style={[type.caption, { fontWeight: '600', color: on ? colors.textOnDark : colors.text }]}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[type.caption, { color: colors.textMuted }]}>
            {formatShortDate(occurredAt)} · {formatTime(occurredAt)}
          </Text>
        </View>

        <View style={styles.noteBox}>
          <Icon name="note.text" size={18} color={colors.textMuted} />
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Catatan (opsional), mis. makan siang tim"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Catatan"
            maxLength={500}
            returnKeyType="done"
            style={styles.noteInput}
          />
        </View>
      </ScrollView>

      <View style={styles.keypadArea}>
        <View style={styles.keypad}>
          {KEYS.map((k) => (
            <Pressable
              key={k}
              onPress={() => onKey(k)}
              onLongPress={k === 'backspace' ? () => setDigits('') : undefined}
              accessibilityRole="button"
              accessibilityLabel={k === 'backspace' ? 'Hapus angka' : k}
              accessibilityHint={k === 'backspace' ? 'Tekan lama untuk menghapus semua' : undefined}
              style={({ pressed }) => [styles.key, pressed && { backgroundColor: colors.border }]}>
              {k === 'backspace' ? (
                <Icon name="delete.left" size={22} color={colors.text} />
              ) : (
                <Text style={styles.keyText}>{k}</Text>
              )}
            </Pressable>
          ))}
        </View>
        <Pressable
          onPress={onSave}
          disabled={saving || amount <= 0}
          accessibilityRole="button"
          accessibilityState={{ disabled: saving || amount <= 0 }}
          style={({ pressed }) => [styles.save, (saving || amount <= 0) && { opacity: 0.45 }, pressed && { backgroundColor: colors.primaryPressed }]}>
          <Text style={[type.bodyStrong, { color: colors.textOnDark }]}>{saving ? 'Menyimpan…' : 'Simpan transaksi'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function AccountPicker({
  accounts,
  value,
  onChange,
}: {
  accounts: { id: string; name: string; color: string }[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <View style={styles.wrap}>
      {accounts.map((a) => {
        const on = a.id === value;
        return (
          <Pressable
            key={a.id}
            onPress={() => onChange(a.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[styles.pill, on ? { backgroundColor: a.color, borderColor: a.color } : { backgroundColor: tint(a.color, '14'), borderColor: 'transparent' }]}>
            <Text style={[type.caption, { fontWeight: '600', color: on ? colors.textOnDark : colors.text }]}>{a.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, paddingTop: spacing.md },
  headerBtn: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  form: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, gap: spacing.lg },
  segment: { flexDirection: 'row', gap: 4, padding: 4, backgroundColor: colors.surfaceMuted, borderRadius: radius.md },
  segmentItem: { flex: 1, height: 38, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: colors.surface, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  amountBox: { alignItems: 'center', gap: 2, paddingVertical: spacing.xs },
  amount: { fontSize: 40, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  block: { gap: spacing.sm },
  label: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  catItem: { width: '23%', flexGrow: 1, height: 72, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: { minHeight: 38, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: 'center', borderWidth: 1 },
  pillOn: { backgroundColor: colors.text, borderColor: colors.text },
  pillOff: { backgroundColor: colors.surface, borderColor: '#D5D9E0' },
  noteBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  noteInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 12 },
  keypadArea: { backgroundColor: colors.background, paddingHorizontal: spacing.sm, paddingTop: 10, paddingBottom: spacing.md, gap: 10 },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  key: { width: '32%', flexGrow: 1, height: 50, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 22, fontWeight: '500', color: colors.text },
  save: { height: 54, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginHorizontal: 2 },
});
