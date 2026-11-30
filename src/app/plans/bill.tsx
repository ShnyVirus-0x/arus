import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { deleteBill, observeBills, saveBill, ValidationError } from '@/data/repositories';
import type { Bill } from '@/domain/types';
import { useLookup } from '@/features/transactions/useLookup';
import { useObservable } from '@/hooks/useObservable';
import { Field, HeaderAction, MoneyField, OptionPills, PrimaryButton, ScreenHeader } from '@/ui/form';
import { colors, spacing, type } from '@/ui/theme';
import { showAlert } from '@/ui/dialog';

const EMPTY: Bill[] = [];

export default function BillFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const bills = useObservable(observeBills, [], EMPTY);
  const existing = bills.find((b) => b.id === id) ?? null;
  if (id && !existing) return <View style={styles.root}><ScreenHeader title="Tagihan" /></View>;
  return <Form key={existing?.id ?? 'new'} existing={existing} />;
}

function Form({ existing }: { existing: Bill | null }) {
  const { accounts, categories } = useLookup();
  const expenseCats = categories.filter((c) => c.type === 'expense');
  const [name, setName] = useState(existing?.name ?? '');
  const [amount, setAmount] = useState(existing?.amount ?? 0);
  const [dueDay, setDueDay] = useState(existing ? String(existing.dueDay) : '');
  const [accountId, setAccountId] = useState<string | null>(existing?.accountId ?? null);
  const [categoryId, setCategoryId] = useState<string | null>(existing?.categoryId ?? null);
  const [active, setActive] = useState(existing?.isActive ?? true);
  const [busy, setBusy] = useState(false);

  const effAccount = accountId ?? accounts[0]?.id ?? null;
  const effCategory = categoryId ?? expenseCats.find((c) => c.name === 'Tagihan')?.id ?? expenseCats[0]?.id ?? null;

  const onSave = async () => {
    setBusy(true);
    try {
      await saveBill(existing?.id ?? null, { name, amount, dueDay: Number(dueDay), accountId: effAccount ?? '', categoryId: effCategory ?? '', isActive: active });
      router.back();
    } catch (e) {
      showAlert(e instanceof ValidationError ? 'Periksa lagi' : 'Gagal menyimpan', e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const onDelete = () =>
    existing &&
    showAlert('Hapus tagihan?', 'Transaksi pembayaran yang sudah tercatat tetap ada.', [
      { text: 'Batal', style: 'cancel' },
      { text: 'Hapus', style: 'destructive', onPress: () => deleteBill(existing.id).then(() => router.back()) },
    ]);

  return (
    <View style={styles.root}>
      <ScreenHeader title={existing ? 'Ubah tagihan' : 'Tagihan baru'} action={existing ? <HeaderAction icon="trash" label="Hapus tagihan" onPress={onDelete} /> : null} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Field label="Nama" value={name} onChangeText={setName} placeholder="mis. Internet rumah, BPJS, Cicilan HP" maxLength={40} autoFocus={!existing} />
        <MoneyField label="Nominal per bulan" value={amount} onChange={setAmount} />
        <Field
          label="Jatuh tempo setiap tanggal"
          value={dueDay}
          onChangeText={(t) => setDueDay(t.replace(/\D/g, '').slice(0, 2))}
          placeholder="1–31"
          keyboardType="number-pad"
        />
        <OptionPills label="Dibayar dari" options={accounts.map((a) => ({ value: a.id, label: a.name, color: a.color }))} value={effAccount} onChange={setAccountId} />
        <OptionPills label="Kategori" options={expenseCats.map((c) => ({ value: c.id, label: c.name }))} value={effCategory} onChange={setCategoryId} />
        <View style={styles.switchRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[type.body, { color: colors.text, fontWeight: '500' }]}>Aktif</Text>
            <Text style={[type.caption, { color: colors.textMuted }]}>Nonaktifkan bila langganan berhenti; riwayat tetap ada.</Text>
          </View>
          <Switch value={active} onValueChange={setActive} trackColor={{ true: colors.income }} accessibilityLabel="Tagihan aktif" />
        </View>
        <PrimaryButton label={busy ? 'Menyimpan…' : 'Simpan'} onPress={onSave} disabled={busy} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, paddingTop: spacing.sm, gap: spacing.xl, paddingBottom: 48 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
