import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Getaran halus. Di web expo-haptics melempar error, jadi dibungkus agar aman dipanggil
 * di mana saja. Kegagalan getaran tidak boleh menggagalkan aksi pengguna.
 */
const run = (fn: () => Promise<void>) => {
  if (Platform.OS === 'web') return;
  fn().catch(() => undefined);
};

export const haptic = {
  tap: () => run(() => Haptics.selectionAsync()),
  light: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  error: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
