import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  createTransaction,
  createTransactions,
  deleteTransaction,
  getTransaction,
  kvGet,
  kvSet,
  updateTransaction,
  ValidationError,
} from '@/data/repositories';
import type { Transaction, TransactionType } from '@/domain/types';
import { useSettings } from '@/data/settings';
import { ADMIN_FEE_CATEGORY, TRANSFER_OUT_CATEGORY } from '@/features/categories/defaults';
import { applyKey, digitsToAmount, type KeypadKey } from '@/features/transactions/amountInput';
import { rememberBackdate } from '@/features/transactions/quickDates';
import {
  buildExternalTransfer,
  COMMON_DESTINATIONS,
  EXTERNAL_TARGET,
  FEE_PRESETS,
  MAX_FEE,
  parseRecipients,
  rememberRecipient,
  type Recipient,
} from '@/features/transactions/externalTransfer';
import { useLookup } from '@/features/transactions/useLookup';
import { formatRupiah } from '@/lib/money';
import { deleteReceiptImage, useReceiptUri } from '@/services/receipts';
import { QuickDatePicker } from '@/ui/QuickDatePicker';
import { Field, HeaderAction, OptionPills, ScreenHeader } from '@/ui/form';
import { Icon } from '@/ui/Icon';
import { colors, radius, spacing, type } from '@/ui/theme';
import { showAlert } from '@/ui/dialog';
import { haptic } from '@/lib/haptics';
import { promptRupiah } from '@/lib/prompt';

const TYPES: { id: TransactionType; label: string; color: string }[] = [
  { id: 'expense', label: 'Pengeluaran', color: colors.expense },
  { id: 'income', label: 'Pemasukan', color: colors.income },
  { id: 'transfer', label: 'Transfer', color: colors.primary },
];
const KEYS: KeypadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'backspace'];
const RECIPIENTS_KEY = 'transfer.recipients';
const feeLabel = (fee: number) => (fee === 0 ? 'Gratis' : formatRupiah(fee));
const isTxType = (v: unknown): v is TransactionType => v === 'expense' || v === 'income' || v === 'transfer';

/** Tambah (tanpa `id`) atau edit (dengan `id`) transaksi. */
export default function AddTransactionScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ type?: string; id?: string; amount?: string; categoryId?: string; accountId?: string; at?: string }>();
  const editId = typeof params.id === 'string' ? params.id : null;
  const { accounts, categories, lookup } = useLookup();
  const { payday, weekendRule } = useSettings();

  const [loaded, setLoaded] = useState<Transaction | null>(null);
  const [txType, setTxType] = useState<TransactionType>(isTxType(params.type) ? params.type : 'expense');
  // Isian awal opsional dari tautan (mis. kartu pengingat gajian). Divalidasi; nilai aneh diabaikan.
  const [digits, setDigits] = useState(() => (/^\d{1,11}$/.test(params.amount ?? '') ? String(Number(params.amount)) : ''));
  const [pickedCategoryId, setCategoryId] = useState<string | null>(() => params.categoryId || null);
  const [pickedAccountId, setAccountId] = useState<string | null>(() => params.accountId || null);
  const [pickedToAccountId, setToAccountId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [occurredAt, setOccurredAt] = useState(() => {
    const at = Number(params.at);
    return Number.isFinite(at) && at > 0 && at <= Date.now() ? new Date(at) : new Date();
  });
  const [saving, setSaving] = useState(false);
  // Transfer ke rekening orang lain
  const [recipient, setRecipient] = useState<Recipient>({ bank: '', name: '' });
  const [fee, setFee] = useState(0);
  const [pickedExtCategoryId, setExtCategoryId] = useState<string | null>(null);
  const [recents, setRecents] = useState<Recipient[]>([]);

  useEffect(() => {
    if (editId) return;
    let alive = true;
    kvGet<unknown>(RECIPIENTS_KEY).then((v) => alive && setRecents(parseRecipients(v)));
    return () => {
      alive = false;
    };
  }, [editId]);

  // Mode edit: muat transaksi sekali (data dari DB = sistem eksternal, jadi setState di callback wajar).
  useEffect(() => {
    if (!editId) return;
    let alive = true;
    getTransaction(editId).then((tx) => {
      if (!alive) return;
      if (!tx) {
        showAlert('Transaksi tidak ditemukan', 'Mungkin sudah dihapus.');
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
  // Hanya untuk transaksi baru: hasilnya pengeluaran biasa, jadi saat diedit tampil sebagai Pengeluaran.
  const external = txType === 'transfer' && !editId && pickedToAccountId === EXTERNAL_TARGET;
  const expenseCategories = categories.filter((c) => c.type === 'expense');
  const byName = (name: string) => expenseCategories.find((c) => c.name.toLowerCase() === name.toLowerCase());
  const fallbackExpense = byName('Lainnya') ?? expenseCategories[0];
  const extCategoryId = expenseCategories.some((c) => c.id === pickedExtCategoryId)
    ? pickedExtCategoryId
    : ((byName(TRANSFER_OUT_CATEGORY) ?? fallbackExpense)?.id ?? null);
  const feeCategoryId = (byName(ADMIN_FEE_CATEGORY) ?? fallbackExpense)?.id ?? null;

  const toAccountId =
    txType !== 'transfer' || external
      ? null
      : pickedToAccountId && pickedToAccountId !== accountId && accountOptions.some((a) => a.id === pickedToAccountId)
        ? pickedToAccountId
        : (accountOptions.find((a) => a.id !== accountId)?.id ?? null);

  const receiptSrc = useReceiptUri(loaded?.receiptFile ?? null);
  const amount = digitsToAmount(digits);
  const meta = TYPES.find((t) => t.id === txType)!;
  const sign = txType === 'expense' || external ? '−' : txType === 'income' ? '+' : '';
  const amountColor = external ? colors.expense : meta.color;
  const fromName = accountOptions.find((a) => a.id === accountId)?.name ?? 'akun';

  const onCustomFee = async () => {
    const value = await promptRupiah('Biaya admin', `Maksimal ${formatRupiah(MAX_FEE)}.`, fee > 0 ? String(fee) : '');
    if (value !== null && value >= 0 && value <= MAX_FEE) setFee(value);
  };

  const onKey = (key: KeypadKey) => {
    haptic.tap();
    setDigits((d) => applyKey(d, key));
  };

  const onSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (external) {
        if (!accountId || !extCategoryId || !feeCategoryId) throw new ValidationError('Pilih akun dan kategori.');
        let list;
        try {
          list = buildExternalTransfer({
            accountId,
            amount,
            fee,
            categoryId: extCategoryId,
            feeCategoryId,
            recipient,
            note,
            occurredAt: occurredAt.getTime(),
          });
        } catch (e) {
          throw new ValidationError(e instanceof Error ? e.message : String(e));
        }
        await createTransactions(list);
        rememberBackdate(occurredAt);
        // Riwayat penerima hanya kenyamanan: kegagalan menyimpannya tidak membatalkan transaksi.
        kvSet(RECIPIENTS_KEY, rememberRecipient(recents, recipient)).catch(() => undefined);
        haptic.success();
        router.back();
        return;
      }
      const input = { type: txType, amount, accountId: accountId ?? '', toAccountId, categoryId, note, occurredAt: occurredAt.getTime() };
      if (editId) await updateTransaction(editId, input);
      else {
        await createTransaction({ ...input, source: 'manual' });
        rememberBackdate(occurredAt);
      }
      haptic.success();
      router.back();
    } catch (e) {
      haptic.error();
      showAlert(e instanceof ValidationError ? 'Periksa lagi' : 'Gagal menyimpan', e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  const onDelete = () => {
    if (!editId) return;
    showAlert('Hapus transaksi?', 'Saldo akun akan dihitung ulang. Tindakan ini tidak bisa dibatalkan.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            deleteReceiptImage(await deleteTransaction(editId));
            router.back();
          } catch (e) {
            showAlert('Gagal menghapus', String(e));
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
          <Text style={[styles.amount, { color: amount > 0 ? amountColor : colors.textMuted }]} numberOfLines={1} adjustsFontSizeToFit>
            {sign}
            {formatRupiah(amount)}
          </Text>
        </View>

        <QuickDatePicker value={occurredAt} onChange={setOccurredAt} payday={payday} weekendRule={weekendRule} />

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
            label="Ke"
            options={[
              ...accountOptions.filter((a) => a.id !== accountId).map((a) => ({ value: a.id, label: a.name, color: a.color })),
              ...(editId ? [] : [{ value: EXTERNAL_TARGET, label: 'Rekening lain' }]),
            ]}
            value={external ? EXTERNAL_TARGET : toAccountId}
            onChange={setToAccountId}
          />
        ) : null}

        {external ? (
          <View style={styles.externalBox}>
            {recents.length ? (
              <OptionPills
                label="Penerima terakhir"
                options={recents.map((r, i) => ({ value: String(i), label: r.name ? `${r.name} · ${r.bank}` : r.bank }))}
                value={String(recents.findIndex((r) => r.bank === recipient.bank && r.name === recipient.name))}
                onChange={(i) => setRecipient(recents[Number(i)])}
              />
            ) : null}
            <OptionPills
              label="Bank / e-wallet tujuan"
              options={COMMON_DESTINATIONS.map((b) => ({ value: b, label: b }))}
              value={COMMON_DESTINATIONS.find((b) => b === recipient.bank) ?? null}
              onChange={(bank) => setRecipient((r) => ({ ...r, bank }))}
            />
            <Field
              label="Atau ketik nama bank / e-wallet"
              value={recipient.bank}
              onChangeText={(bank) => setRecipient((r) => ({ ...r, bank }))}
              placeholder="mis. Bank Jatim"
              maxLength={40}
              autoCorrect={false}
            />
            <Field
              label="Nama penerima (opsional)"
              value={recipient.name}
              onChangeText={(name) => setRecipient((r) => ({ ...r, name }))}
              placeholder="mis. Ibu, Budi, Kos Melati"
              maxLength={60}
              autoCorrect={false}
            />
            <OptionPills
              label="Biaya admin"
              options={[
                ...FEE_PRESETS.map((f) => ({ value: String(f), label: feeLabel(f) })),
                { value: 'custom', label: (FEE_PRESETS as readonly number[]).includes(fee) ? 'Lainnya…' : formatRupiah(fee) },
              ]}
              value={(FEE_PRESETS as readonly number[]).includes(fee) ? String(fee) : 'custom'}
              onChange={(v) => (v === 'custom' ? void onCustomFee() : setFee(Number(v)))}
            />
            <OptionPills
              label="Dicatat sebagai"
              options={expenseCategories.map((c) => ({ value: c.id, label: c.name, color: c.color }))}
              value={extCategoryId}
              onChange={setExtCategoryId}
            />
            <Text style={[type.small, { color: colors.textMuted, lineHeight: 17 }]}>
              Uang keluar dari akun Anda, jadi dicatat sebagai pengeluaran dan masuk hitungan budget.
              {amount > 0 ? ` Saldo ${fromName} berkurang ${formatRupiah(amount + fee)}${fee > 0 ? ` (termasuk admin ${formatRupiah(fee)})` : ''}.` : ''}
            </Text>
          </View>
        ) : null}

        <View style={styles.noteBox}>
          <Icon name="note.text" size={18} color={colors.textMuted} />
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={external ? 'Catatan (opsional), mis. bayar arisan' : 'Catatan (opsional), mis. makan siang tim'}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Catatan"
            maxLength={500}
            returnKeyType="done"
            style={styles.noteInput}
          />
        </View>

        {receiptSrc ? (
          <View style={styles.block}>
            <Text style={styles.label}>Foto struk</Text>
            <Image source={{ uri: receiptSrc }} style={styles.receipt} contentFit="cover" accessibilityLabel="Foto struk" />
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
  externalBox: { gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: '#F7F8FA' },
  noteBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  noteInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 12 },
  receipt: { width: '100%', height: 220, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted },
  keypadArea: { backgroundColor: colors.background, paddingHorizontal: spacing.sm, paddingTop: 10, paddingBottom: spacing.md, gap: 10 },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  key: { width: '32%', flexGrow: 1, height: 50, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 22, fontWeight: '500', color: colors.text },
  save: { height: 54, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginHorizontal: 2 },
});
