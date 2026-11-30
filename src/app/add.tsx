import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { createTransaction, deleteTransaction, getTransaction, updateTransaction, ValidationError } from '@/data/repositories';
import type { Transaction, TransactionType } from '@/domain/types';
import { applyKey, digitsToAmount, type KeypadKey } from '@/features/transactions/amountInput';
import { useLookup } from '@/features/transactions/useLookup';
import { formatRupiah } from '@/lib/money';
import { deleteReceiptImage, receiptUri } from '@/services/receipts';
import { HeaderAction, OptionPills, ScreenHeader } from '@/ui/form';
import { Icon } from '@/ui/Icon';
import { colors, radius, spacing, type } from '@/ui/theme';

const TYPES: { id: TransactionType; label: string; color: string }[] = [
  { id: 'expense', label: 'Pengeluaran', color: colors.expense },
  { id: 'income', label: 'Pemasukan', color: colors.income },
  { id: 'transfer', label: 'Transfer', color: colors.primary },
];
const KEYS: KeypadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'backspace'];
const isTxType = (v: unknown): v is TransactionType => v === 'expense' || v === 'income' || v === 'transfer';

/** Tambah (tanpa `id`) atau edit (dengan `id`) transaksi. */
export default function AddTransactionScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ type?: string; id?: string }>();
  const editId = typeof params.id === 'string' ? params.id : null;
  const { accounts, categories, lookup } = useLookup();

  const [loaded, setLoaded] = useState<Transaction | null>(null);
  const [txType, setTxType] = useState<TransactionType>(isTxType(params.type) ? params.type : 'expense');
  const [digits, setDigits] = useState('');
  const [pickedCategoryId, setCategoryId] = useState<string | null>(null);
  const [pickedAccountId, setAccountId] = useState<string | null>(null);
  const [pickedToAccountId, setToAccountId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [occurredAt, setOccurredAt] = useState(() => new Date());
  const [saving, setSaving] = useState(false);
  const [maxDate] = useState(() => new Date(Date.now() + 86_400_000));

  // Mode edit: muat transaksi sekali (data dari DB = sistem eksternal, jadi setState di callback wajar).
  useEffect(() => {
    if (!editId) return;
    let alive = true;
    getTransaction(editId).then((tx) => {
      if (!alive) return;
      if (!tx) {
        Alert.alert('Transaksi tidak ditemukan', 'Mungkin sudah dihapus.');
        router.back();
        return;
      }
      setLoaded(tx);
      setTxType(tx.type);
      setDigits(String(tx.amount));
      setCategoryId(tx.categoryId);
      setAccountId(tx.accountId);
      setToAccountId(tx.toAccountId);
      setNote(tx.note);
      setOccurredAt(new Date(tx.occurredAt));
    });
    return () => {
      alive = false;
    };
  }, [editId]);

  // Saat edit, akun/kategori yang kini diarsipkan tetap bisa dipertahankan.
  const accountOptions = useMemo(() => {
    const extra = [loaded?.accountId, loaded?.toAccountId].flatMap((id) => {
      const a = id ? lookup.accounts.get(id) : undefined;
      return a && a.isArchived ? [a] : [];
    });
    return [...accounts, ...extra];
  }, [accounts, loaded, lookup]);

  const typeCategories = useMemo(() => {
    const t = txType === 'income' ? 'income' : 'expense';
    const list = categories.filter((c) => c.type === t);
    const archived = loaded?.categoryId ? lookup.categories.get(loaded.categoryId) : undefined;
    return archived?.isArchived && archived.type === t ? [...list, archived] : list;
  }, [categories, txType, loaded, lookup]);

  // Nilai efektif diturunkan (bukan useEffect+setState) agar default selalu valid.
  const accountId = pickedAccountId && accountOptions.some((a) => a.id === pickedAccountId) ? pickedAccountId : (accountOptions[0]?.id ?? null);
  const categoryId =
    txType === 'transfer' ? null : typeCategories.some((c) => c.id === pickedCategoryId) ? pickedCategoryId : (typeCategories[0]?.id ?? null);
  const toAccountId =
    txType !== 'transfer'
      ? null
      : pickedToAccountId && pickedToAccountId !== accountId && accountOptions.some((a) => a.id === pickedToAccountId)
        ? pickedToAccountId
        : (accountOptions.find((a) => a.id !== accountId)?.id ?? null);

  const amount = digitsToAmount(digits);
  const meta = TYPES.find((t) => t.id === txType)!;
  const sign = txType === 'expense' ? '−' : txType === 'income' ? '+' : '';

  const onKey = (key: KeypadKey) => {
    Haptics.selectionAsync();
    setDigits((d) => applyKey(d, key));
  };

  const onSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const input = { type: txType, amount, accountId: accountId ?? '', toAccountId, categoryId, note, occurredAt: occurredAt.getTime() };
      if (editId) await updateTransaction(editId, input);
      else await createTransaction({ ...input, source: 'manual' });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(e instanceof ValidationError ? 'Periksa lagi' : 'Gagal menyimpan', e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  const onDelete = () => {
    if (!editId) return;
    Alert.alert('Hapus transaksi?', 'Saldo akun akan dihitung ulang. Tindakan ini tidak bisa dibatalkan.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            deleteReceiptImage(await deleteTransaction(editId));
            router.back();
          } catch (e) {
            Alert.alert('Gagal menghapus', String(e));
          }
        },
      },
    ]);
  };

  return (
    <View style={[styles.root, { paddingBottom: insets.bottom }]}>
      <ScreenHeader
        close
        title={editId ? 'Ubah transaksi' : 'Transaksi baru'}
        action={editId ? <HeaderAction icon="trash" label="Hapus transaksi" onPress={onDelete} /> : null}
      />

      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <View style={styles.segment} accessibilityRole="tablist">
          {TYPES.map((t) => {
            const on = t.id === txType;
            return (
              <Pressable key={t.id} onPress={() => setTxType(t.id)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.segmentItem, on && styles.segmentOn]}>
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

        <OptionPills
          label={txType === 'income' ? 'Masuk ke akun' : 'Dari akun'}
          options={accountOptions.map((a) => ({ value: a.id, label: a.name, color: a.color }))}
          value={accountId}
          onChange={setAccountId}
        />
        {txType === 'transfer' ? (
          <OptionPills
            label="Ke akun"
            options={accountOptions.filter((a) => a.id !== accountId).map((a) => ({ value: a.id, label: a.name, color: a.color }))}
            value={toAccountId}
            onChange={setToAccountId}
          />
        ) : null}

        <View style={styles.dateRow}>
          <Icon name="calendar" size={18} color={colors.textMuted} />
          <Text style={[type.body, { color: colors.text, flex: 1 }]}>Waktu</Text>
          <DateTimePicker
            value={occurredAt}
            mode="datetime"
            display="compact"
            locale="id-ID"
            maximumDate={maxDate}
            onValueChange={(_, date) => setOccurredAt(date)}
            accessibilityLabel="Tanggal dan jam transaksi"
          />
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

        {loaded?.receiptFile ? (
          <View style={styles.block}>
            <Text style={styles.label}>Foto struk</Text>
            <Image source={{ uri: receiptUri(loaded.receiptFile) }} style={styles.receipt} contentFit="cover" accessibilityLabel="Foto struk" />
          </View>
        ) : null}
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
              {k === 'backspace' ? <Icon name="delete.left" size={22} color={colors.text} /> : <Text style={styles.keyText}>{k}</Text>}
            </Pressable>
          ))}
        </View>
        <Pressable
          onPress={onSave}
          disabled={saving || amount <= 0}
          accessibilityRole="button"
          accessibilityState={{ disabled: saving || amount <= 0 }}
          style={({ pressed }) => [styles.save, (saving || amount <= 0) && { opacity: 0.45 }, pressed && { backgroundColor: colors.primaryPressed }]}>
          <Text style={[type.bodyStrong, { color: colors.textOnDark }]}>{saving ? 'Menyimpan…' : editId ? 'Simpan perubahan' : 'Simpan transaksi'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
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
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  noteBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  noteInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 12 },
  receipt: { width: '100%', height: 220, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted },
  keypadArea: { backgroundColor: colors.background, paddingHorizontal: spacing.sm, paddingTop: 10, paddingBottom: spacing.md, gap: 10 },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  key: { width: '32%', flexGrow: 1, height: 50, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 22, fontWeight: '500', color: colors.text },
  save: { height: 54, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginHorizontal: 2 },
});
