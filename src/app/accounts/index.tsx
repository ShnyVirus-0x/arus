import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { observeAllTransactions } from '@/data/repositories';
import type { Transaction } from '@/domain/types';
import { computeBalances } from '@/features/accounts/balance';
import { ACCOUNT_KIND_ICON, ACCOUNT_KIND_LABEL } from '@/features/categories/defaults';
import { useLookup } from '@/features/transactions/useLookup';
import { useObservable } from '@/hooks/useObservable';
import { formatRupiah } from '@/lib/money';
import { Card } from '@/ui/components';
import { GroupTitle, HeaderAction, ListRow, ScreenHeader } from '@/ui/form';
import { colors, spacing, type } from '@/ui/theme';

const EMPTY: Transaction[] = [];
const KINDS = ['bank', 'ewallet', 'cash'] as const;

export default function AccountsScreen() {
  const { allAccounts } = useLookup();
  const txs = useObservable(observeAllTransactions, [], EMPTY);
  const balances = useMemo(() => computeBalances(allAccounts, txs), [allAccounts, txs]);
  const active = allAccounts.filter((a) => !a.isArchived);
  const archived = allAccounts.filter((a) => a.isArchived);
  const total = active.reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);

  return (
    <View style={styles.root}>
      <ScreenHeader title="Kelola akun" action={<HeaderAction icon="plus" label="Tambah akun" onPress={() => router.push('/accounts/form')} />} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={{ gap: 2, paddingHorizontal: 4 }}>
          <Text style={[type.caption, { color: colors.textMuted }]}>Total semua akun</Text>
          <Text style={[type.largeTitle, { color: colors.text, fontVariant: ['tabular-nums'] }]}>{formatRupiah(total)}</Text>
        </View>

        {KINDS.map((kind) => {
          const list = active.filter((a) => a.kind === kind);
          if (list.length === 0) return null;
          return (
            <View key={kind} style={{ gap: spacing.sm }}>
              <GroupTitle>{ACCOUNT_KIND_LABEL[kind]}</GroupTitle>
              <Card>
                {list.map((a, i) => (
                  <ListRow
                    key={a.id}
                    divider={i > 0}
                    icon={ACCOUNT_KIND_ICON[a.kind]}
                    color={a.color}
                    title={a.name}
                    subtitle={a.isHiddenOnHome ? 'Digabung di Beranda' : 'Tampil di Beranda'}
                    value={formatRupiah(balances.get(a.id) ?? 0)}
                    onPress={() => router.push({ pathname: '/accounts/form', params: { id: a.id } })}
                  />
                ))}
              </Card>
            </View>
          );
        })}

        {archived.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            <GroupTitle>Diarsipkan</GroupTitle>
            <Card>
              {archived.map((a, i) => (
                <ListRow
                  key={a.id}
                  divider={i > 0}
                  icon="archivebox"
                  color={colors.textMuted}
                  title={a.name}
                  subtitle="Riwayat tetap tersimpan"
                  onPress={() => router.push({ pathname: '/accounts/form', params: { id: a.id } })}
                />
              ))}
            </Card>
          </View>
        ) : null}

        <Text style={[type.caption, { color: colors.textMuted, textAlign: 'center' }]}>
          Saldo dihitung dari saldo awal dan semua transaksi. Ketuk akun untuk mencocokkan saldo.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, paddingTop: spacing.sm, gap: spacing.xl, paddingBottom: 48 },
});
