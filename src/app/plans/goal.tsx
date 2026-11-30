import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { archiveGoal, observeGoals, saveGoal, ValidationError } from '@/data/repositories';
import type { Goal } from '@/domain/types';
import { useObservable } from '@/hooks/useObservable';
import { MONTHS_SHORT } from '@/lib/date';
import { ColorPicker, Field, HeaderAction, MoneyField, OptionPills, PrimaryButton, ScreenHeader } from '@/ui/form';
import { colors, spacing, type } from '@/ui/theme';
import { showAlert } from '@/ui/dialog';

const EMPTY: Goal[] = [];

/** 36 bulan ke depan sebagai pilihan tenggat (lebih cepat dari date picker untuk tingkat bulan). */
function monthOptions(now: Date) {
  return Array.from({ length: 36 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    return { value: String(d.getTime()), label: `${MONTHS_SHORT[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` };
  });
}

export default function GoalFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const goals = useObservable(observeGoals, [], EMPTY);
  const existing = goals.find((g) => g.id === id) ?? null;
  if (id && !existing) return <View style={styles.root}><ScreenHeader title="Target" /></View>;
  return <Form key={existing?.id ?? 'new'} existing={existing} />;
}

function Form({ existing }: { existing: Goal | null }) {
  const [name, setName] = useState(existing?.name ?? '');
  const [target, setTarget] = useState(existing?.target ?? 0);
  const [color, setColor] = useState(existing?.color ?? '#0F7B53');
  const [hasDeadline, setHasDeadline] = useState(existing ? existing.deadline !== null : true);
  const [options] = useState(() => monthOptions(new Date()));
  const [deadline, setDeadline] = useState<string>(existing?.deadline ? String(existing.deadline) : options[6].value);
  const [busy, setBusy] = useState(false);

  const onSave = async () => {
    setBusy(true);
    try {
      await saveGoal(existing?.id ?? null, { name, target, color, deadline: hasDeadline ? Number(deadline) : null });
      router.back();
    } catch (e) {
      showAlert(e instanceof ValidationError ? 'Periksa lagi' : 'Gagal menyimpan', e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const allOptions = options.some((o) => o.value === deadline) ? options : [{ value: deadline, label: 'Tenggat lama' }, ...options];

  return (
    <View style={styles.root}>
      <ScreenHeader
        title={existing ? 'Ubah target' : 'Target baru'}
        action={
          existing ? (
            <HeaderAction
              icon="archivebox"
              label="Arsipkan target"
              onPress={() =>
                showAlert('Arsipkan target?', 'Target disembunyikan dari daftar.', [
                  { text: 'Batal', style: 'cancel' },
                  { text: 'Arsipkan', style: 'destructive', onPress: () => archiveGoal(existing.id).then(() => router.back()) },
                ])
              }
            />
          ) : null
        }
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Field label="Nama" value={name} onChangeText={setName} placeholder="mis. Dana darurat, Liburan" maxLength={40} autoFocus={!existing} />
        <MoneyField label="Target" value={target} onChange={setTarget} />
        <View style={styles.switchRow}>
          <Text style={[type.body, { color: colors.text, fontWeight: '500', flex: 1 }]}>Punya tenggat</Text>
          <Switch value={hasDeadline} onValueChange={setHasDeadline} trackColor={{ true: colors.income }} accessibilityLabel="Punya tenggat" />
        </View>
        {hasDeadline ? <OptionPills label="Tercapai pada bulan" options={allOptions} value={deadline} onChange={setDeadline} /> : null}
        <ColorPicker value={color} onChange={setColor} />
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
