import { ActionSheetIOS, Alert, Platform } from 'react-native';

/**
 * API dialog lintas platform. Di iOS memakai Alert/ActionSheet bawaan; di web
 * (react-native-web tidak mengimplementasikan Alert) memakai DialogHost di root.
 * Signature showAlert sama dengan Alert.alert agar mudah dipakai.
 */
export interface DialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: (value?: string) => void;
}

export type PromptKind = 'plain-text' | 'secure-text' | 'number';

export interface DialogRequest {
  title: string;
  message?: string;
  buttons: DialogButton[];
  input?: { kind: PromptKind; initial: string };
}

type Listener = (request: DialogRequest | null) => void;
let listener: Listener | null = null;
const queue: DialogRequest[] = [];

/** Dipanggil DialogHost (web) untuk menerima permintaan dialog. */
export function registerDialogHost(l: Listener | null): void {
  listener = l;
  if (l && queue.length) l(queue[0]);
}

/** DialogHost memanggil ini setelah sebuah tombol ditekan. */
export function dialogClosed(): void {
  queue.shift();
  listener?.(queue[0] ?? null);
}

function enqueue(request: DialogRequest): void {
  queue.push(request);
  if (queue.length === 1) listener?.(request);
}

export function showAlert(title: string, message?: string, buttons?: DialogButton[]): void {
  const list = buttons?.length ? buttons : [{ text: 'OK' }];
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, list);
    return;
  }
  enqueue({ title, message, buttons: list });
}

export function showPrompt(title: string, message: string, buttons: DialogButton[], kind: PromptKind, initial = ''): void {
  if (Platform.OS !== 'web') {
    const iosKind = kind === 'number' ? 'plain-text' : kind;
    Alert.prompt(title, message, buttons, iosKind, initial, kind === 'number' ? 'numbers-and-punctuation' : undefined);
    return;
  }
  enqueue({ title, message, buttons, input: { kind, initial } });
}

/** Lembar pilihan. `onSelect` menerima indeks opsi (indeks batal juga dilaporkan). */
export function showActionSheet(
  options: { title?: string; options: string[]; destructiveButtonIndex?: number; cancelButtonIndex: number },
  onSelect: (index: number) => void,
): void {
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(options, onSelect);
    return;
  }
  enqueue({
    title: options.title ?? 'Pilih',
    buttons: options.options.map((text, i) => ({
      text,
      style: i === options.cancelButtonIndex ? 'cancel' : i === options.destructiveButtonIndex ? 'destructive' : 'default',
      onPress: () => onSelect(i),
    })),
  });
}
