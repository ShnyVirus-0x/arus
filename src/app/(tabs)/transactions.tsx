import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { deleteTransaction, observeTransactionsBetween } from '@/data/repositories';
import { useSettings } from '@/data/settings';
import type { Transaction } from '@/domain/types';
import { computeCashflow } from '@/features/accounts/balance';
import { getNextPayPeriod, getPayPeriod, getPreviousPayPeriod, periodKindLabel, type PayPeriod } from '@/features/budget/period';
import { filterTransactions, groupByDay, type QuickFilter } from '@/features/transactions/grouping';
import { TransactionRow } from '@/features/transactions/TransactionRow';
import { useLookup } from '@/features/transactions/useLookup';
import { useObservable } from '@/hooks/useObservable';
import { useToday } from '@/hooks/useToday';
import { formatRupiah } from '@/lib/money';
import { deleteReceiptImage } from '@/services/receipts';
import { Chip, EmptyState } from '@/ui/components';
import { AddTransactionFab } from '@/ui/Fab';
import { Icon } from '@/ui/Icon';
import { colors, MIN_TOUCH, radius, spacing, type } from '@/ui/theme';
import { showActionSheet, showAlert } from '@/ui/dialog';

const EMPTY: Transaction[] = [];

export default function TransactionsScreen() {
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { payday, weekendRule } = useSettings();
  const { accounts, lookup } = useLookup();

  const current = useMemo(() => getPayPeriod(today, payday, weekendRule), [today, payday, weekendRule]);
  const [offset, setOffset] = useState(0); // 0 = periode berjalan, −1 = sebelumnya, dst.

  const period = useMemo(() => {
    let p: PayPeriod = current;
    for (let i = 0; i > offset; i--) p = getPreviousPayPeriod(p, payday, weekendRule);
    for (let i = 0; i < offset; i++) p = getNextPayPeriod(p, payday, weekendRule);
    return p;
  }, [current, offset, payday, weekendRule]);

  const txs = useObservable(() => observeTransactionsBetween(period.start, period.end), [period.start.getTime(), period.end.getTime()], EMPTY);

  const [query, setQuery] = useState('');
  const [filterKey, setFilterKey] = useState('all');

  const filters = useMemo(() => {
    const list: { key: string; label: string; filter: QuickFilter }[] = [
      { key: 'all', label: 'Semua', filter: { kind: 'all' } },
      { key: 'expense', label: 'Pengeluaran', filter: { kind: 'type', type: 'expense' } },
      { key: 'income', label: 'Pemasukan', filter: { kind: 'type', type: 'income' } },
    ];
    for (const a of accounts.filter((x) => x.kind === 'bank')) {
      list.push({ key: `acc:${a.id}`, label: a.name, filter: { kind: 'account', accountId: a.id } });
    }
    if (accounts.some((a) => a.kind === 'cash')) list.push({ key: 'cash', label: 'Tunai', filter: { kind: 'accountKind', accountKind: 'cash' } });
    if (accounts.some((a) => a.kind === 'ewallet')) list.push({ key: 'ewallet', label: 'E-wallet', filter: { kind: 'accountKind', accountKind: 'ewallet' } });
    return list;
  }, [accounts]);

  const filtered = useMemo(() => {
    const active: QuickFilter = filters.find((f) => f.key === filterKey)?.filter ?? { kind: 'all' };
    return filterTransactions(txs, active, query, lookup);
  }, [txs, filters, filterKey, query, lookup]);
  const sections = useMemo(() => groupByDay(filtered, today), [filtered, today]);
  const cashflow = useMemo(() => computeCashflow(txs), [txs]);

  const onLongPress = (tx: Transaction) => {
    showActionSheet(
      { options: ['Hapus transaksi', 'Batal'], destructiveButtonIndex: 0, cancelButtonIndex: 1 },
      (index) => {
        if (index !== 0) return;
        showAlert('Hapus transaksi?', 'Saldo akun akan dihitung ulang. Tindakan ini tidak bisa dibatalkan.', [
          { text: 'Batal', style: 'cancel' },
          {
            text: 'Hapus',
            style: 'destructive',
            onPress: () =>
              deleteTransaction(tx.id)
                .then(deleteReceiptImage)
                .catch((e) => showAlert('Gagal menghapus', String(e))),
          },
        ]);
      },
    );
  };

  const header = (
    <View style={{ gap: spacing.lg, paddingBottom: spacing.sm }}>
      <View style={styles.titleRow}>
        <Text style={[type.largeTitle, { color: colors.text }]} accessibilityRole="header">
          Riwayat
        </Text>
      </View>

      <View style={styles.periodRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Periode sebelumnya" onPress={() => setOffset((o) => o - 1)} style={styles.arrow}>
          <Icon name="chevron.left" size={18} color={colors.text} />
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Text style={[type.bodyStrong, { color: colors.text }]}>{period.label}</Text>
          <Text style={[type.small, { color: colors.textMuted }]}>{offset === 0 ? (period.isCalendarMonth ? 'Bulan berjalan' : 'Periode berjalan') : periodKindLabel(period)}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Periode berikutnya"
          accessibilityState={{ disabled: offset >= 0 }}
          disabled={offset >= 0}
          onPress={() => setOffset((o) => Math.min(0, o + 1))}
          style={styles.arrow}>
          <Icon name="chevron.right" size={18} color={offset >= 0 ? colors.border : colors.text} />
        </Pressable>
      </View>

      <View style={styles.search}>
        <Icon name="magnifyingglass" size={16} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Cari catatan, kategori, nominal"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Cari transaksi"
          clearButtonMode="while-editing"
          returnKeyType="search"
          style={styles.searchInput}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.xl }} style={{ marginHorizontal: -spacing.xl }}>
        {filters.map((f) => (
          <Chip key={f.key} label={f.label} selected={filterKey === f.key} onPress={() => setFilterKey(f.key)} />
        ))}
      </ScrollView>

      <View style={styles.summary}>
        <SummaryCell label="Masuk" value={formatRupiah(cashflow.income, 'always')} color={colors.income} />
        <SummaryCell label="Keluar" value={formatRupiah(-cashflow.expense)} color={colors.expense} bordered />
        <SummaryCell label="Selisih" value={formatRupiah(cashflow.net, 'always')} color={colors.text} />
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      <SectionList
        sections={sections}
        keyExtractor={(tx) => tx.id}
        stickySectionHeadersEnabled={false}
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
        ListHeaderComponent={header}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <Text style={[type.caption, { color: colors.textMuted }]}>{formatRupiah(section.net, 'always')}</Text>
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <View
            style={[
              styles.item,
              index === 0 && styles.itemFirst,
              index === section.data.length - 1 && styles.itemLast,
            ]}>
            <TransactionRow
              tx={item}
              lookup={lookup}
              showDivider={index > 0}
              meta="time"
              onPress={(t) => router.push({ pathname: '/add', params: { id: t.id } })}
              onLongPress={onLongPress}
            />
          </View>
        )}
        ListEmptyComponent={
          <EmptyState
            icon="tray"
            title={query || filterKey !== 'all' ? 'Tidak ada yang cocok' : 'Belum ada transaksi di periode ini'}
            body={query || filterKey !== 'all' ? 'Coba kata kunci atau filter lain.' : 'Transaksi yang Anda catat akan muncul di sini.'}
          />
        }
        ListFooterComponent={
          sections.length > 0 ? (
            <Text style={[type.caption, styles.hint]}>Ketuk untuk mengubah · tekan lama untuk menghapus</Text>
          ) : undefined
        }
      />
      <AddTransactionFab />
    </View>
  );
}

function SummaryCell({ label, value, color, bordered }: { label: string; value: string; color: string; bordered?: boolean }) {
  return (
    <View style={[styles.summaryCell, bordered && styles.summaryBordered]}>
      <Text style={[type.small, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[type.caption, { color, fontWeight: '600', fontVariant: ['tabular-nums'] }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, paddingBottom: 120 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  periodRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: 4 },
  arrow: { width: MIN_TOUCH, height: MIN_TOUCH + 8, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, height: MIN_TOUCH, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, fontSize: 15, color: colors.text },
  summary: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 12 },
  summaryCell: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 6 },
  summaryBordered: { borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 4, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  sectionTitle: { fontSize: 13, fontWeight: '600', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.4 },
  item: { backgroundColor: colors.surface, overflow: 'hidden' },
  itemFirst: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  itemLast: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  hint: { color: colors.textMuted, textAlign: 'center', paddingTop: spacing.xl },
});
