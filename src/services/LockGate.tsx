import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { useSettings } from '@/data/settings';
import { Icon } from '@/ui/Icon';
import { colors, type } from '@/ui/theme';

/** Kunci ulang bila aplikasi di background lebih dari 30 detik. */
const RELOCK_AFTER_MS = 30_000;

export async function canUseBiometrics(): Promise<boolean> {
  return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
}

/**
 * Pengaman layar: Face ID / Touch ID, dengan kode sandi iPhone sebagai cadangan.
 * Selain mengunci, layar juga ditutup saat aplikasi tidak aktif sehingga saldo
 * tidak terlihat di app switcher iOS.
 */
export function LockGate({ children }: { children: ReactNode }) {
  const { lockEnabled } = useSettings();
  const [locked, setLocked] = useState(lockEnabled);
  const [covered, setCovered] = useState(false);
  const [busy, setBusy] = useState(false);
  const backgroundAt = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Buka Arus',
        cancelLabel: 'Batal',
        disableDeviceFallback: false, // izinkan kode sandi iPhone bila Face ID gagal
      });
      if (result.success) setLocked(false);
    } finally {
      setBusy(false);
    }
  }, [busy]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (!lockEnabled) return;
      if (state === 'active') {
        setCovered(false);
        if (backgroundAt.current && Date.now() - backgroundAt.current > RELOCK_AFTER_MS) setLocked(true);
        backgroundAt.current = null;
      } else {
        setCovered(true);
        if (state === 'background') backgroundAt.current ??= Date.now();
      }
    });
    return () => sub.remove();
  }, [lockEnabled]);

  // Minta Face ID otomatis setiap kali layar kunci muncul (sedikit tertunda agar
  // aplikasi benar-benar aktif; dialog Face ID gagal bila dipanggil saat transisi).
  useEffect(() => {
    if (!lockEnabled || !locked) return;
    const timer = setTimeout(() => void unlock(), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockEnabled, locked]);

  const showLock = lockEnabled && locked;

  return (
    <View style={{ flex: 1 }}>
      {children}
      {showLock || (lockEnabled && covered) ? (
        <View style={styles.cover} accessibilityViewIsModal>
          <Icon name="lock.fill" size={40} color={colors.textOnDark} />
          <Text style={[type.title, { color: colors.textOnDark }]}>Arus terkunci</Text>
          {showLock ? (
            <Pressable onPress={unlock} accessibilityRole="button" style={styles.button} disabled={busy}>
              <Icon name="faceid" size={20} color={colors.text} />
              <Text style={[type.bodyStrong, { color: colors.text }]}>{busy ? 'Memeriksa…' : 'Buka dengan Face ID'}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, backgroundColor: colors.hero, alignItems: 'center', justifyContent: 'center', gap: 16 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 52, paddingHorizontal: 24, borderRadius: 16, backgroundColor: colors.surface, marginTop: 8 },
});

/** Persiapan saat kunci dinyalakan. iOS: cukup pastikan Face ID/kode sandi tersedia. */
export async function prepareLock(): Promise<boolean> {
  return canUseBiometrics();
}
