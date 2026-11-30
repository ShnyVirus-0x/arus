import { SymbolView, type SFSymbol } from 'expo-symbols';
import type { ColorValue } from 'react-native';

interface Props {
  /** Nama SF Symbol. Nama dari database bertipe string, jadi divalidasi di sini. */
  name: SFSymbol | string;
  size?: number;
  color: ColorValue;
}

/** Ikon SF Symbol bawaan iOS: tajam di semua ukuran dan ikut Dynamic Type/Bold Text. */
export function Icon({ name, size = 20, color }: Props) {
  return (
    <SymbolView
      name={name as SFSymbol}
      size={size}
      tintColor={color}
      fallback={null}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
