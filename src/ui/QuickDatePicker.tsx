import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { WeekendRule } from '@/domain/types';
import { getPayPeriod } from '@/features/budget/period';
import { isSameDay, isSelectableDay, monthGrid, periodOf, recentBackdate, withDay } from '@/features/transactions/quickDates';
import { haptic } from '@/lib/haptics';
import { addDays, DAYS_SHORT, formatShortDate, formatTime, MONTHS_LONG } from '@/lib/date';

import { DateTimeField } from './DateTimeField';
import { Icon } from './Icon';
import { colors, radius, spacing, type } from './theme';

const WEEK_HEAD = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

interface Props {
  value: Date;
  onChange: (date: Date) => void;
  payday: number;
  weekendRule: WeekendRule;
}

/**
 * Pemilih tanggal transaksi yang cepat: chip Hari ini / Kemarin / tanggal terakhir dipakai,
 * kalender satu ketukan (dengan penanda tanggal gajian), dan keterangan periode budget
 * supaya jelas transaksi masuk ke periode mana.
 */
export function QuickDatePicker({ value, onChange, payday, weekendRule }: Props) {
  const insets = useSafeAreaInsets();
  const [now] = useState(() => new Date());
  const [recent] = useState(() => recentBackdate(now));
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => ({ year: value.getFullYear(), month: value.getMonth() }));

  const yesterday = addDays(now, -1);
  const period = periodOf(value, now, payday, weekendRule);
  const past = period.offset < 0;

  const pick = (day: Date) => {
    haptic.tap();
    onChange(withDay(value, day));
  };

  const chips: { key: string; label: string; a11y: string; day: Date; icon?: string }[] = [
    { key: 'today', label: 'Hari ini', a11y: 'Hari ini', day: now },
    { key: 'yesterday', label: 'Kemarin', a11y: 'Kemarin', day: yesterday },
    ...(recent ? [{ key: 'recent', label: formatShortDate(recent), a11y: `${formatShortDate(recent)}, tanggal terakhir dipakai`, day: recent, icon: 'clock' }] : []),
  ];
  const chipSelected = chips.some((c) => isSameDay(c.day, value));

  const isCurrentMonth = view.year === now.getFullYear() && view.month === now.getMonth();
  const shiftMonth = (delta: number) =>
    setView((v) => {
      const d = new Date(v.year, v.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  const toggleCalendar = () => {
    if (!open) setView({ year: value.getFullYear(), month: value.getMonth() });
    setOpen((o) => !o);
  };

  return (
    <View style={styles.root}>
      <Text style={styles.label}>Tanggal</Text>

      <View style={styles.chips}>
        {chips.map((c) => {
          const on = isSameDay(c.day, value);
          return (
            <Pressable key={c.key} onPress={() => pick(c.day)} accessibilityRole="button" accessibilityLabel={c.a11y} accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]}>
              {c.icon ? <Icon name={c.icon} size={14} color={on ? colors.textOnDark : colors.textMuted} /> : null}
              <Text style={[type.caption, styles.chipText, on && { color: colors.textOnDark }]}>{c.label}</Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={toggleCalendar}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel="Pilih tanggal lain dari kalender"
          style={[styles.chip, !chipSelected && styles.chipOn]}>
          <Icon name="calendar" size={16} color={!chipSelected ? colors.textOnDark : colors.text} />
          {chipSelected ? null : <Text style={[type.caption, styles.chipText, { color: colors.textOnDark }]}>{formatShortDate(value)}</Text>}
        </Pressable>
      </View>

      <View style={[styles.summary, past && { backgroundColor: colors.warningSoft }]} accessibilityLiveRegion="polite">
        <Text style={[type.caption, { color: colors.text, fontWeight: '600' }]}>
          {DAYS_SHORT[value.getDay()]}, {formatShortDate(value)} {value.getFullYear()} · {formatTime(value)}
        </Text>
        <Text style={[type.small, { color: past ? colors.warning : colors.textMuted }]}>
          Masuk {period.name.toLowerCase()} ({period.range})
        </Text>
      </View>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Tutup kalender" />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]} accessibilityViewIsModal>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetTitleRow}>
            <Text style={[type.heading, { color: colors.text }]}>Pilih tanggal</Text>
            <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Selesai" hitSlop={8}>
              <Text style={[type.bodyStrong, { color: colors.primary }]}>Selesai</Text>
            </Pressable>
          </View>
          <Text style={[type.small, { color: past ? colors.warning : colors.textMuted, paddingHorizontal: spacing.xs }]}>
            {DAYS_SHORT[value.getDay()]}, {formatShortDate(value)} {value.getFullYear()} · {period.name} ({period.range})
          </Text>
          <View style={styles.calHeader}>
            <Pressable onPress={() => shiftMonth(-1)} accessibilityRole="button" accessibilityLabel="Bulan sebelumnya" hitSlop={8} style={styles.navBtn}>
              <Icon name="chevron.left" size={18} color={colors.text} />
            </Pressable>
            <Text style={[type.bodyStrong, { color: colors.text }]}>
              {MONTHS_LONG[view.month]} {view.year}
            </Text>
            <Pressable
              onPress={() => shiftMonth(1)}
              disabled={isCurrentMonth}
              accessibilityRole="button"
              accessibilityLabel="Bulan berikutnya"
              accessibilityState={{ disabled: isCurrentMonth }}
              hitSlop={8}
              style={[styles.navBtn, isCurrentMonth && { opacity: 0.3 }]}>
              <Icon name="chevron.right" size={18} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.week}>
            {WEEK_HEAD.map((d) => (
              <Text key={d} style={[type.small, styles.weekHead]}>
                {d}
              </Text>
            ))}
          </View>
          {monthGrid(view.year, view.month).map((week, wi) => (
            <View key={wi} style={styles.week}>
              {week.map((day, di) => {
                if (!day) return <View key={di} style={styles.cell} />;
                const selectable = isSelectableDay(day, now);
                const selected = isSameDay(day, value);
                const today = isSameDay(day, now);
                const isPayday = isSameDay(getPayPeriod(day, payday, weekendRule).start, day);
                return (
                  <Pressable
                    key={di}
                    disabled={!selectable}
                    onPress={() => {
                      pick(day);
                      setOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${day.getDate()} ${MONTHS_LONG[day.getMonth()]}${isPayday ? ', tanggal gajian' : ''}`}
                    accessibilityState={{ selected, disabled: !selectable }}
                    style={styles.cell}>
                    <View style={[styles.dayCircle, today && !selected && styles.todayRing, selected && styles.daySelected]}>
                      <Text style={[styles.dayText, !selectable && { color: colors.border }, selected && { color: colors.textOnDark, fontWeight: '700' }]}>{day.getDate()}</Text>
                    </View>
                    {isPayday ? <View style={[styles.paydayDot, selected && { backgroundColor: colors.primary }]} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ))}

          <View style={styles.legend}>
            <View style={styles.paydayDotStatic} />
            <Text style={[type.small, { color: colors.textMuted }]}>Tanggal gajian (awal periode)</Text>
          </View>

          <View style={styles.timeRow}>
            <Text style={[type.caption, { color: colors.textMuted, flex: 1 }]}>Atur jam (opsional)</Text>
            <DateTimeField value={value} maximumDate={addDays(now, 1)} onChange={onChange} accessibilityLabel="Tanggal dan jam transaksi" />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  label: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 13,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#D5D9E0',
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { fontWeight: '600', color: colors.text },
  summary: { borderRadius: radius.md, backgroundColor: colors.surfaceMuted, paddingHorizontal: spacing.md, paddingVertical: 10, gap: 2 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.xs,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  sheetHandle: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: spacing.xs },
  sheetTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.xs },
  calHeader: { paddingTop: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.xs, paddingBottom: spacing.xs },
  navBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  week: { flexDirection: 'row' },
  weekHead: { flex: 1, textAlign: 'center', color: colors.textMuted, paddingVertical: 4 },
  cell: { flex: 1, height: 46, alignItems: 'center', justifyContent: 'center' },
  dayCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  todayRing: { borderWidth: 1.5, borderColor: colors.primary },
  daySelected: { backgroundColor: colors.primary },
  dayText: { fontSize: 16, color: colors.text, fontVariant: ['tabular-nums'] },
  paydayDot: { position: 'absolute', bottom: 2, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.income },
  paydayDotStatic: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.income },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.xs, paddingTop: spacing.xs },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xs, paddingTop: spacing.sm },
});
