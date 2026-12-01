import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from './Icon';
import { colors, MIN_TOUCH, radius, spacing, tint, type } from './theme';

// Kuning & hitam: agar akun bisa disamakan dengan warna kartu (mis. Mandiri kuning/hitam).
export const PALETTE = ['#2F5BEA', '#075985', '#0F766E', '#0F7B53', '#A16207', '#B45309', '#C2410C', '#B91C1C', '#BE185D', '#7E22CE', '#6D28D9', '#475569', '#111827'];

export const CATEGORY_ICONS = [
  'fork.knife', 'cup.and.saucer.fill', 'cart.fill', 'bag.fill', 'car.fill', 'fuelpump.fill', 'tram.fill', 'airplane',
  'bolt.fill', 'wifi', 'phone.fill', 'drop.fill', 'house.fill', 'tshirt.fill', 'heart.fill', 'cross.case.fill',
  'book.fill', 'graduationcap.fill', 'play.circle.fill', 'film.fill', 'gamecontroller.fill', 'music.note', 'dumbbell.fill', 'scissors',
  'gift.fill', 'pawprint.fill', 'figure.and.child.holdinghands', 'wrench.and.screwdriver.fill', 'briefcase.fill', 'chart.line.uptrend.xyaxis',
  'wallet.pass.fill', 'banknote.fill', 'sparkles', 'star.fill', 'ellipsis.circle.fill',
];

/** Header layar dorong/modal: kembali, judul, aksi opsional. */
export function ScreenHeader({ title, close, action }: { title: string; close?: boolean; action?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: close ? spacing.md : insets.top + 4 }]}>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={close ? 'Tutup' : 'Kembali'} style={styles.headerBtn}>
        <Icon name={close ? 'xmark' : 'chevron.left'} size={18} color={colors.text} />
      </Pressable>
      <Text style={[type.heading, { color: colors.text, flex: 1, textAlign: 'center' }]} accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.headerBtn}>{action}</View>
    </View>
  );
}

export function HeaderAction({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.headerBtn}>
      <Icon name={icon} size={20} color={colors.primary} />
    </Pressable>
  );
}

export function Field({ label, ...input }: { label: string } & TextInputProps) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.textMuted} accessibilityLabel={label} style={styles.input} {...input} />
    </View>
  );
}

/** Input nominal: menampilkan titik ribuan, menyimpan angka bulat. */
export function MoneyField({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <Field
      label={label}
      value={value > 0 ? `Rp ${value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}` : ''}
      onChangeText={(t) => {
        const digits = t.replace(/\D/g, '').slice(0, 11);
        onChange(digits ? Number(digits) : 0);
      }}
      placeholder="Rp 0"
      keyboardType="number-pad"
    />
  );
}

export function OptionPills<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label?: string;
  options: { value: T; label: string; color?: string }[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.wrap}>
        {options.map((o) => {
          const on = o.value === value;
          const c = o.color ?? colors.text;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.pill, on ? { backgroundColor: c, borderColor: c } : { backgroundColor: o.color ? tint(c, '14') : colors.surface, borderColor: o.color ? 'transparent' : '#D5D9E0' }]}>
              <Text style={[type.caption, { fontWeight: '600', color: on ? colors.textOnDark : colors.text }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>Warna</Text>
      <View style={styles.wrap}>
        {PALETTE.map((c) => (
          <Pressable
            key={c}
            onPress={() => onChange(c)}
            accessibilityRole="button"
            accessibilityLabel={`Warna ${c}`}
            accessibilityState={{ selected: c === value }}
            style={[styles.swatch, { backgroundColor: c, borderColor: c === value ? colors.text : 'transparent' }]}>
            {c === value ? <Icon name="checkmark" size={16} color={colors.textOnDark} /> : null}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function IconPicker({ value, color, onChange }: { value: string; color: string; onChange: (i: string) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>Ikon</Text>
      <View style={styles.wrap}>
        {CATEGORY_ICONS.map((i) => {
          const on = i === value;
          return (
            <Pressable
              key={i}
              onPress={() => onChange(i)}
              accessibilityRole="button"
              accessibilityLabel={`Ikon ${i}`}
              accessibilityState={{ selected: on }}
              style={[styles.iconCell, { backgroundColor: on ? tint(color, '33') : colors.surfaceMuted, borderColor: on ? color : 'transparent' }]}>
              <Icon name={i} size={20} color={on ? color : colors.textMuted} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function PrimaryButton({ label, onPress, disabled, tone = 'primary' }: { label: string; onPress: () => void; disabled?: boolean; tone?: 'primary' | 'danger' | 'secondary' }) {
  const bg = tone === 'primary' ? colors.primary : tone === 'danger' ? colors.dangerSoft : colors.surfaceMuted;
  const fg = tone === 'primary' ? colors.textOnDark : tone === 'danger' ? colors.danger : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.button, { backgroundColor: bg }, disabled && { opacity: 0.45 }, pressed && { opacity: 0.8 }]}>
      <Text style={[type.bodyStrong, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

/** Baris daftar ala pengaturan iOS. */
export function ListRow({
  icon,
  color,
  title,
  subtitle,
  value,
  onPress,
  divider,
  right,
}: {
  icon: string;
  color: string;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  divider?: boolean;
  right?: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && onPress && { backgroundColor: colors.surfaceMuted }]}>
      <View style={[styles.rowIcon, { backgroundColor: tint(color) }]}>
        <Icon name={icon} size={17} color={color} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={[type.body, { color: colors.text, fontWeight: '500' }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[type.caption, { color: colors.textMuted }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? <Text style={[type.caption, { color: colors.textMuted, fontVariant: ['tabular-nums'] }]}>{value}</Text> : null}
      {right}
      {onPress && !right ? <Icon name="chevron.right" size={14} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

export function GroupTitle({ children }: { children: string }) {
  return (
    <Text style={styles.groupTitle} accessibilityRole="header">
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, paddingBottom: spacing.sm, backgroundColor: colors.background },
  headerBtn: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  input: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.text },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: { minHeight: 38, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: 'center', borderWidth: 1 },
  swatch: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  iconCell: { width: MIN_TOUCH + 4, height: MIN_TOUCH + 4, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  button: { height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10, paddingHorizontal: 16 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowIcon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  groupTitle: { fontSize: 13, fontWeight: '600', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.4, paddingHorizontal: 4 },
});
