import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Transaction } from '@/domain/types';
import { formatTime } from '@/lib/date';
import { formatRupiah } from '@/lib/money';
import { IconCircle } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { colors, type } from '@/ui/theme';

import type { TransactionLookup } from './grouping';

interface Props {
  tx: Transaction;
  lookup: TransactionLookup;
  showDivider: boolean;
  /** Tampilkan tanggal (Beranda) atau jam saja (Riwayat, sudah dikelompokkan per hari). */
  meta: 'time' | 'date';
  onPress?: (tx: Transaction) => void;
  onLongPress?: (tx: Transaction) => void;
}

const SOURCE_LABEL: Record<Transaction['source'], string | null> = {
  manual: null,
  receipt: 'Struk',
  mutation: 'Mutasi',
  ewallet: 'Impor',
};

function TransactionRowBase({ tx, lookup, showDivider, meta, onPress, onLongPress }: Props) {
  const category = tx.categoryId ? lookup.categories.get(tx.categoryId) : undefined;
  const account = lookup.accounts.get(tx.accountId);
  const toAccount = tx.toAccountId ? lookup.accounts.get(tx.toAccountId) : undefined;
  const date = new Date(tx.occurredAt);

  const isTransfer = tx.type === 'transfer';
  const title = tx.note || (isTransfer ? `Transfer ke ${toAccount?.name ?? '—'}` : (category?.name ?? 'Tanpa kategori'));
  const where = isTransfer ? `${account?.name ?? '—'} → ${toAccount?.name ?? '—'}` : (account?.name ?? '—');
  const when = meta === 'time' ? formatTime(date) : `${date.getDate()}/${date.getMonth() + 1}`;
  const subtitle = [isTransfer ? 'Transfer' : category?.name, where, when].filter(Boolean).join(' · ');

  const amountText =
    tx.type === 'income' ? formatRupiah(tx.amount, 'always') : tx.type === 'expense' ? formatRupiah(-tx.amount) : formatRupiah(tx.amount);
  const amountColor = tx.type === 'income' ? colors.income : tx.type === 'expense' ? colors.expense : colors.text;
  const source = SOURCE_LABEL[tx.source];

  return (
    <Pressable
      onPress={onPress ? () => onPress(tx) : undefined}
      onLongPress={onLongPress ? () => onLongPress(tx) : undefined}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${amountText}, ${subtitle}`}
      accessibilityHint={onPress ? 'Ketuk untuk mengubah' : undefined}
      style={({ pressed }) => [styles.row, showDivider && styles.divider, pressed && { backgroundColor: colors.surfaceMuted }]}>
      <IconCircle
        icon={isTransfer ? 'arrow.left.arrow.right' : (category?.icon ?? 'questionmark.circle')}
        color={isTransfer ? '#334155' : (category?.color ?? colors.textMuted)}
      />
      <View style={styles.body}>
        <Text style={[type.body, styles.title]} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.metaRow}>
          <Text style={[type.caption, { color: colors.textMuted, flexShrink: 1 }]} numberOfLines={1}>
            {subtitle}
          </Text>
          {tx.receiptFile ? <Icon name="doc.text" size={12} color={colors.textMuted} /> : null}
          {source ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{source}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <Text style={[type.bodyStrong, { color: amountColor, fontVariant: ['tabular-nums'] }]}>{amountText}</Text>
    </Pressable>
  );
}

export const TransactionRow = memo(TransactionRowBase);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, minHeight: 64 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  body: { flex: 1, minWidth: 0, gap: 2 },
  title: { color: colors.text, fontWeight: '500' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badge: { backgroundColor: colors.primarySoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: 11, fontWeight: '600', color: colors.primaryPressed },
});
