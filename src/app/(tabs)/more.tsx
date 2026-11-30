import { useMemo } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { updateSettings, useSettings } from '@/data/settings';
import { getPayPeriod } from '@/features/budget/period';
import { useToday } from '@/hooks/useToday';
import { promptRupiah, promptText } from '@/lib/prompt';
import { Card, IconCircle } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { colors, spacing, type } from '@/ui/theme';

export default function MoreScreen() {
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const today = useToday();
  const period = useMemo(
    () => getPayPeriod(today, settings.payday, settings.weekendRule),
    [today, settings.payday, settings.weekendRule],
  );

  const save = (patch: Parameters<typeof updateSettings>[0]) =>
    updateSettings(patch).catch((e) => Alert.alert('Gagal menyimpan', e instanceof Error ? e.message : String(e)));

  const onPayday = async () => {
    const value = await promptRupiah('Tanggal gajian', 'Masukkan tanggal 1–31. Untuk bulan yang lebih pendek dipakai hari terakhir bulan itu.', String(settings.payday));
    if (value === null) return;
    if (value < 1 || value > 31) {
      Alert.alert('Tanggal tidak valid', 'Masukkan angka 1 sampai 31.');
      return;
    }
    save({ payday: value });
  };

  const onName = async () => {
    const value = await promptText('Nama panggilan', 'Ditampilkan di Beranda. Kosongkan untuk memakai salam.', settings.displayName);
    if (value !== null) save({ displayName: value.slice(0, 40) });
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
      <Text style={[type.largeTitle, { color: colors.text }]} accessibilityRole="header">
        Lainnya
      </Text>

      <Group title="Periode anggaran">
        <Row icon="calendar" color={colors.income} label="Tanggal gajian" sub={`Periode sekarang ${period.label}`} value={`Tgl ${settings.payday}`} onPress={onPayday} />
        <View style={[styles.row, styles.divider]}>
          <IconCircle icon="calendar.badge.clock" color={colors.primary} size={32} />
          <View style={styles.rowBody}>
            <Text style={[type.body, { color: colors.text, fontWeight: '500' }]}>Maju jika akhir pekan</Text>
            <Text style={[type.caption, { color: colors.textMuted }]}>Gajian di Sabtu/Minggu dihitung dari Jumat sebelumnya</Text>
          </View>
          <Switch
            value={settings.weekendRule === 'previous-workday'}
            onValueChange={(on) => save({ weekendRule: on ? 'previous-workday' : 'none' })}
            trackColor={{ true: colors.income }}
            accessibilityLabel="Maju jika akhir pekan"
          />
        </View>
      </Group>

      <Group title="Profil">
        <Row icon="person.crop.circle" color={colors.textMuted} label="Nama panggilan" sub="Ditampilkan di Beranda" value={settings.displayName || 'Belum diisi'} onPress={onName} />
      </Group>

      <Group title="Segera hadir">
        {['Kelola akun & kategori', 'Impor mutasi Mandiri & struk', 'Tagihan & target tabungan', 'Kunci Face ID & cadangan iCloud'].map((label, i) => (
          <View key={label} style={[styles.row, i > 0 && styles.divider]}>
            <IconCircle icon="clock" color={colors.textMuted} size={32} />
            <Text style={[type.body, { color: colors.textMuted, flex: 1 }]}>{label}</Text>
          </View>
        ))}
      </Group>

      <Text style={[type.caption, { color: colors.textMuted, textAlign: 'center' }]}>
        Arus 1.0 · Semua data tersimpan di iPhone ini.
      </Text>
    </ScrollView>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={styles.groupTitle} accessibilityRole="header">
        {title}
      </Text>
      <Card>{children}</Card>
    </View>
  );
}

function Row({ icon, color, label, sub, value, onPress }: { icon: string; color: string; label: string; sub: string; value: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}, ${value}`} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
      <IconCircle icon={icon} color={color} size={32} />
      <View style={styles.rowBody}>
        <Text style={[type.body, { color: colors.text, fontWeight: '500' }]}>{label}</Text>
        <Text style={[type.caption, { color: colors.textMuted }]}>{sub}</Text>
      </View>
      <Text style={[type.caption, { color: colors.textMuted }]}>{value}</Text>
      <Icon name="chevron.right" size={14} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, paddingBottom: 48, gap: spacing.xl },
  groupTitle: { fontSize: 13, fontWeight: '600', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.4, paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8, paddingHorizontal: 16 },
  rowBody: { flex: 1, gap: 2 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
