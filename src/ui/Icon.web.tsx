import { SymbolView } from 'expo-symbols';
import type { ColorValue } from 'react-native';

import { FALLBACK_MATERIAL, SF_TO_MATERIAL } from './iconMap';

interface Props {
  name: string;
  size?: number;
  color: ColorValue;
}

/** Versi web: nama SF Symbol diterjemahkan ke Material Symbols (font bawaan expo-symbols). */
export function Icon({ name, size = 20, color }: Props) {
  const material = SF_TO_MATERIAL[name] ?? FALLBACK_MATERIAL;
  return (
    <SymbolView
      name={{ web: material as any }}
      size={size}
      tintColor={color}
      fallback={null}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
