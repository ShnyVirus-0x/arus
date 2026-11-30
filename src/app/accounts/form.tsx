import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import {
  createAccount,
  observeAllTransactions,
  reconcileAccountBalance,
  setAccountArchived,
  updateAccount,
  ValidationError,
} from '@/data/repositories';
import type { AccountKind, Transaction } from '@/domain/types';
import { computeBalances } from '@/features/accounts/balance';
import { useLookup } from '@/features/transactions/useLookup';
import { useObservable } from '@/hooks/useObservable';
import { formatRupiah } from '@/lib/money';
import { Card } from '@/ui/components';
import { ColorPicker, Field, MoneyField, OptionPills, PrimaryButton, ScreenHeader } from '@/ui/form';
import { colors, spacing, type } from '@/ui/theme';
import { showAlert } from '@/ui/dialog';

const EMPTY: Transaction[] = [];
const KIND_OPTIONS: { value: AccountKind; label: string }[] = [
  { value: 'bank', label: 'Rekening bank' },
  { value: 'ewallet', label: 'E-wallet' },
  { value: 'cash', label: 'Tunai' },
];

export default function AccountFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { allAccounts } = useLookup();
  const existing = allAccounts.find((a) => a.id === id);
  const txs = useObservable(observeAllTransactions, [], EMPTY);
  const balance = useMemo(() => (existing ? (computeBalances([existing], txs).get(existing.id) ?? 0) : 0), [existing, txs]);

  // State form diinisialisasi dari data saat layar dibuka (key di bawah memaksa remount saat data datang).
  return existing || !id ? (
    <Form key={existing?.id ?? 'new'} existing={existing ?? null} balance={balance} />
  ) : (
    <View style={styles.root}>
      <ScreenHeader title="Akun" />
    </View>
  );
}

function Form({ existing, balance }: { existing: ReturnType<typeof useLookup>['allAccounts'][number] | null; balance: number }) {
  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<AccountKind>(existing?.kind ?? 'bank');
  const [color, setColor] = useState(existing?.color ?? '#075985');
  const [hidden, setHidden] = useState(existing?.isHiddenOnHome ?? false);
  const [initial, setInitial] = useState(0);
  const [actual, setActual] = useState(balance);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      router.back();
    } catch (e) {
      showAlert(e instanceof ValidationError ? 'Periksa lagi' : 'Gagal menyimpan', e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const onSave = () =>
    run(async () => {
      if (existing) {
        await updateAccount(existing.id, { name, kind, color, isHiddenOnHome: hidden });
        if (actual !== balance) await reconcileAccountBalance(existing.id, actual, balance);
      } else {
        await createAccount({ name, kind, color, isHiddenOnHome: hidden, initialBalance: initial });
      }
    });

  const onArchive = () => {
    if (!existing) return;
    if (!existing.isArchived && balance !== 0) {
      showAlert('Saldo belum nol', `Pindahkan dulu sisa ${formatRupiah(balance)} ke akun lain (transfer), lalu arsipkan.`);
      return;
    }
    run(() => setAccountArchived(existing.id, !existing.isArchived));
  };

  return (
    <View style={styles.root}>
      <ScreenHeader title={existing ? 'Ubah akun' : 'Akun baru'} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Field label="Nama" value={name} onChangeText={setName} placeholder="mis. Mandiri, Jago, Dompet" maxLength={40} autoFocus={!existing} />
        <OptionPills label="Jenis" options={KIND_OPTIONS} value={kind} onChange={setKind} />
        <ColorPicker value={color} onChange={setColor} />

        {existing ? (
          <Card style={styles.card}>
            <Text style={[type.caption, { color: colors.textMuted }]}>Saldo tercatat: {formatRupiah(balance)}</Text>
            <MoneyField label="Saldo asli saat ini (cocokkan saldo)" value={Math.max(0, actual)} onChange={setActual} />
            <Text style={[type.small, { color: colors.textMuted }]}>Saldo awal akun disesuaikan; riwayat transaksi tidak berubah.</Text>
          </Card>
        ) : (
          <MoneyField label="Saldo awal" value={initial} onChange={setInitial} />
        )}

        <View style={styles.switchRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[type.body, { color: colors.text, fontWeight: '500' }]}>Gabungkan di Beranda</Text>
            <Text style={[type.caption, { color: colors.textMuted }]}>Untuk akun yang jarang dipakai; saldo tetap dihitung di total.</Text>
          </View>
          <Switch value={hidden} onValueChange={setHidden} trackColor={{ true: colors.income }} accessibilityLabel="Gabungkan di Beranda" />
        </View>

        <PrimaryButton label={busy ? 'Menyimpan…' : 'Simpan'} onPress={onSave} disabled={busy} />
        {existing ? (
          <PrimaryButton label={existing.isArchived ? 'Aktifkan lagi' : 'Arsipkan akun'} tone={existing.isArchived ? 'secondary' : 'danger'} onPress={onArchive} disabled={busy} />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, paddingTop: spacing.sm, gap: spacing.xl, paddingBottom: 48 },
  card: { padding: spacing.lg, gap: spacing.md },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
