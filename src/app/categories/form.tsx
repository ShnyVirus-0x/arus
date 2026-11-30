import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { createCategory, setCategoryArchived, updateCategory, ValidationError } from '@/data/repositories';
import type { Category, CategoryType } from '@/domain/types';
import { useLookup } from '@/features/transactions/useLookup';
import { IconCircle } from '@/ui/components';
import { ColorPicker, Field, IconPicker, PrimaryButton, ScreenHeader } from '@/ui/form';
import { colors, spacing, type } from '@/ui/theme';
import { showAlert } from '@/ui/dialog';

export default function CategoryFormScreen() {
  const { id, type: typeParam } = useLocalSearchParams<{ id?: string; type?: string }>();
  const { allCategories } = useLookup();
  const existing = allCategories.find((c) => c.id === id) ?? null;
  if (id && !existing) return <View style={styles.root}><ScreenHeader title="Kategori" /></View>;
  return <Form key={existing?.id ?? 'new'} existing={existing} type={typeParam === 'income' ? 'income' : 'expense'} />;
}

function Form({ existing, type: newType }: { existing: Category | null; type: CategoryType }) {
  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? 'sparkles');
  const [color, setColor] = useState(existing?.color ?? '#2F5BEA');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      router.back();
    } catch (e) {
      showAlert(e instanceof ValidationError ? 'Periksa lagi' : 'Gagal menyimpan', e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <ScreenHeader title={existing ? 'Ubah kategori' : 'Kategori baru'} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.preview}>
          <IconCircle icon={icon} color={color} size={56} />
          <Text style={[type.heading, { color: colors.text }]}>{name || 'Nama kategori'}</Text>
          <Text style={[type.caption, { color: colors.textMuted }]}>{(existing?.type ?? newType) === 'income' ? 'Pemasukan' : 'Pengeluaran'}</Text>
        </View>
        <Field label="Nama" value={name} onChangeText={setName} placeholder="mis. Kos, Bensin, Kiriman orang tua" maxLength={24} autoFocus={!existing} />
        <IconPicker value={icon} color={color} onChange={setIcon} />
        <ColorPicker value={color} onChange={setColor} />
        <PrimaryButton
          label={busy ? 'Menyimpan…' : 'Simpan'}
          disabled={busy}
          onPress={() => run(() => (existing ? updateCategory(existing.id, { name, icon, color }) : createCategory({ name, icon, color, type: newType })))}
        />
        {existing ? (
          <PrimaryButton
            label={existing.isArchived ? 'Aktifkan lagi' : 'Arsipkan kategori'}
            tone={existing.isArchived ? 'secondary' : 'danger'}
            disabled={busy}
            onPress={() => run(() => setCategoryArchived(existing.id, !existing.isArchived))}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, paddingTop: spacing.sm, gap: spacing.xl, paddingBottom: 48 },
  preview: { alignItems: 'center', gap: 6, paddingVertical: spacing.sm },
});
