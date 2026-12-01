import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { dialogClosed, registerDialogHost, type DialogRequest } from './dialog';
import { colors, radius, spacing, type } from './theme';

/**
 * Pengganti Alert untuk web/PWA. Dipasang sekali di root layout.
 * Di iOS tidak merender apa pun (dialog bawaan sistem yang dipakai).
 */
export function DialogHost() {
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const [value, setValue] = useState('');
  const [reveal, setReveal] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    registerDialogHost((r) => {
      setRequest(r);
      setValue(r?.input?.initial ?? '');
      setReveal(false);
    });
    return () => registerDialogHost(null);
  }, []);

  if (!request) return null;

  const press = (index: number) => {
    const button = request.buttons[index];
    const input = request.input ? value : undefined;
    dialogClosed();
    button?.onPress?.(input);
  };
  const cancelIndex = request.buttons.findIndex((b) => b.style === 'cancel');
  const primaryIndex = request.buttons.findIndex((b) => b.style !== 'cancel');
  const stacked = request.buttons.length > 2;

  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => press(cancelIndex >= 0 ? cancelIndex : 0)}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityRole="alert" aria-modal>
          <Text style={[type.heading, styles.center, { color: colors.text }]}>{request.title}</Text>
          {request.message ? <Text style={[type.caption, styles.center, { color: colors.textMuted, lineHeight: 19 }]}>{request.message}</Text> : null}
          {request.input ? (
            <TextInput
              autoFocus
              value={value}
              onChangeText={setValue}
              secureTextEntry={request.input.kind === 'secure-text' && !reveal}
              // Cegah Safari mengisi/menyarankan password akun web lain ke kolom ini.
              autoComplete="off"
              textContentType="none"
              inputMode={request.input.kind === 'number' ? 'decimal' : 'text'}
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={() => primaryIndex >= 0 && press(primaryIndex)}
              accessibilityLabel={request.title}
              style={styles.input}
            />
          ) : null}
          {request.input?.kind === 'secure-text' ? (
            <Pressable onPress={() => setReveal((r) => !r)} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'flex-start' }}>
              <Text style={[type.caption, { color: colors.primary, fontWeight: '600' }]}>{reveal ? 'Sembunyikan' : 'Tampilkan'}</Text>
            </Pressable>
          ) : null}
          <View style={[styles.buttons, stacked && { flexDirection: 'column' }]}>
            {request.buttons.map((b, i) => (
              <Pressable
                key={`${b.text}-${i}`}
                onPress={() => press(i)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.button, !stacked && { flex: 1 }, pressed && { backgroundColor: colors.surfaceMuted }]}>
                <Text
                  style={[
                    type.bodyStrong,
                    { textAlign: 'center', color: b.style === 'destructive' ? colors.expense : b.style === 'cancel' ? colors.textMuted : colors.primary },
                  ]}>
                  {b.text}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  card: { width: '100%', maxWidth: 340, backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.xl, gap: spacing.md },
  center: { textAlign: 'center' },
  input: { minHeight: 46, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, fontSize: 16, color: colors.text },
  buttons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  button: { minHeight: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, backgroundColor: '#F7F8FA' },
});
