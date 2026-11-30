import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { CategoryType } from '@/domain/types';
import { useLookup } from '@/features/transactions/useLookup';
import { Card } from '@/ui/components';
import { GroupTitle, HeaderAction, ListRow, OptionPills, ScreenHeader } from '@/ui/form';
import { colors, spacing, type } from '@/ui/theme';

export default function CategoriesScreen() {
  const { allCategories } = useLookup();
  const [kind, setKind] = useState<CategoryType>('expense');
  const list = allCategories.filter((c) => c.type === kind);
  const active = list.filter((c) => !c.isArchived);
  const archived = list.filter((c) => c.isArchived);

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Kategori"
        action={<HeaderAction icon="plus" label="Tambah kategori" onPress={() => router.push({ pathname: '/categories/form', params: { type: kind } })} />}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <OptionPills
          options={[
            { value: 'expense', label: 'Pengeluaran' },
            { value: 'income', label: 'Pemasukan' },
          ]}
          value={kind}
          onChange={setKind}
        />
        <Card>
          {active.map((c, i) => (
            <ListRow key={c.id} divider={i > 0} icon={c.icon} color={c.color} title={c.name} onPress={() => router.push({ pathname: '/categories/form', params: { id: c.id } })} />
          ))}
        </Card>
        {archived.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            <GroupTitle>Diarsipkan</GroupTitle>
            <Card>
              {archived.map((c, i) => (
                <ListRow key={c.id} divider={i > 0} icon="archivebox" color={colors.textMuted} title={c.name} onPress={() => router.push({ pathname: '/categories/form', params: { id: c.id } })} />
              ))}
            </Card>
          </View>
        ) : null}
        <Text style={[type.caption, { color: colors.textMuted, textAlign: 'center' }]}>
          Kategori yang diarsipkan tidak muncul di pilihan, tetapi transaksi lamanya tetap tampil.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, paddingTop: spacing.sm, gap: spacing.lg, paddingBottom: 48 },
});
