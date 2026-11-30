import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from './Icon';
import { colors } from './theme';

/** Tombol tambah transaksi yang selalu terjangkau ibu jari. */
export function AddTransactionFab() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Tambah transaksi"
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push('/add');
      }}
      style={({ pressed }) => [styles.fab, pressed && { backgroundColor: colors.primaryPressed }]}>
      <Icon name="plus" size={26} color={colors.textOnDark} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
});
