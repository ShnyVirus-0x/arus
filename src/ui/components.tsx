import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon } from './Icon';
import { colors, MIN_TOUCH, radius, spacing, tint, type } from './theme';

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function IconCircle({ icon, color, size = 40 }: { icon: string; color: string; size?: number }) {
  return (
    <View style={[styles.iconCircle, { width: size, height: size, borderRadius: size / 2, backgroundColor: tint(color) }]}>
      <Icon name={icon} size={size * 0.5} color={color} />
    </View>
  );
}

export function ProgressBar({ ratio, color, height = 8 }: { ratio: number; color: string; height?: number }) {
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <View
      style={[styles.track, { height, borderRadius: height / 2 }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <View style={{ width: `${pct}%`, height: '100%', backgroundColor: color, borderRadius: height / 2 }} />
    </View>
  );
}

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
}

export function Chip({ label, selected, onPress }: ChipProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={4}
      style={({ pressed }) => [
        styles.chip,
        selected ? styles.chipSelected : styles.chipIdle,
        pressed && { opacity: 0.7 },
      ]}>
      <Text style={[styles.chipText, { color: selected ? colors.textOnDark : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={[type.heading, { color: colors.text }]} accessibilityRole="header">
        {title}
      </Text>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={10} style={styles.sectionAction}>
          <Text style={[type.body, { color: colors.primary, fontWeight: '500' }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <View style={styles.empty}>
      <IconCircle icon={icon} color={colors.textMuted} size={56} />
      <Text style={[type.bodyStrong, { color: colors.text, textAlign: 'center' }]}>{title}</Text>
      <Text style={[type.caption, { color: colors.textMuted, textAlign: 'center' }]}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden' },
  iconCircle: { alignItems: 'center', justifyContent: 'center' },
  track: { backgroundColor: colors.border, overflow: 'hidden' },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: 'center', borderWidth: 1 },
  chipSelected: { backgroundColor: colors.text, borderColor: colors.text },
  chipIdle: { backgroundColor: colors.surface, borderColor: '#D5D9E0' },
  chipText: { fontSize: 13, fontWeight: '600' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionAction: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: 32, paddingHorizontal: spacing.xxl },
});
