import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { kvGet, kvSet } from '@/data/repositories';
import { useSettings } from '@/data/settings';
import { Icon } from '@/ui/Icon';
import { colors, type } from '@/ui/theme';

/**
 * Kunci PWA dengan Face ID lewat passkey (WebAuthn, autentikator platform).
 *
 * Catatan jujur: tanpa server, verifikasi tanda tangan tidak dilakukan; kunci ini menahan
 * orang yang memegang HP Anda yang sudah terbuka, setara kunci aplikasi pada umumnya.
 * Datanya sendiri tetap dilindungi enkripsi perangkat iOS.
 */
const CREDENTIAL_KEY = 'lock.credentialId';
const RELOCK_AFTER_MS = 30_000;

const toB64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const challenge = () => crypto.getRandomValues(new Uint8Array(32));

export async function canUseBiometrics(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

/** Dipanggil saat pengguna menyalakan kunci: membuat passkey lokal (memunculkan Face ID). */
export async function prepareLock(): Promise<boolean> {
  if (!(await canUseBiometrics())) return false;
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: challenge(),
      rp: { name: 'Arus', id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'arus', displayName: 'Arus' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!credential) return false;
  await kvSet(CREDENTIAL_KEY, toB64(credential.rawId));
  return true;
}

async function verify(): Promise<boolean> {
  const id = await kvGet<string>(CREDENTIAL_KEY);
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: challenge(),
      rpId: location.hostname,
      userVerification: 'required',
      allowCredentials: id ? [{ type: 'public-key', id: fromB64(id) }] : [],
      timeout: 60_000,
    },
  });
  return !!assertion;
}

export function LockGate({ children }: { children: ReactNode }) {
  const { lockEnabled } = useSettings();
  const [locked, setLocked] = useState(lockEnabled);
  const [hiddenAt, setHiddenAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const unlock = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      if (await verify()) setLocked(false);
    } catch {
      setError('Face ID dibatalkan atau gagal. Coba lagi.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (!lockEnabled) return;
      if (document.visibilityState === 'hidden') {
        setHiddenAt(Date.now());
      } else {
        setHiddenAt((at) => {
          if (at && Date.now() - at > RELOCK_AFTER_MS) setLocked(true);
          return null;
        });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [lockEnabled]);

  const showLock = lockEnabled && locked;
  const covered = lockEnabled && hiddenAt !== null;

  return (
    <View style={{ flex: 1 }}>
      {children}
      {showLock || covered ? (
        <View style={styles.cover} aria-modal>
          <Icon name="lock.fill" size={40} color={colors.textOnDark} />
          <Text style={[type.title, { color: colors.textOnDark }]}>Arus terkunci</Text>
          {showLock ? (
            <Pressable onPress={unlock} accessibilityRole="button" style={styles.button} disabled={busy}>
              <Icon name="faceid" size={20} color={colors.text} />
              <Text style={[type.bodyStrong, { color: colors.text }]}>{busy ? 'Memeriksa…' : 'Buka dengan Face ID'}</Text>
            </Pressable>
          ) : null}
          {error ? <Text style={[type.caption, { color: colors.textOnDarkMuted }]}>{error}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, backgroundColor: colors.hero, alignItems: 'center', justifyContent: 'center', gap: 16, zIndex: 1000 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 52, paddingHorizontal: 24, borderRadius: 16, backgroundColor: colors.surface, marginTop: 8 },
});
