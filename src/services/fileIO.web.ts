import * as DocumentPicker from 'expo-document-picker';

/**
 * PWA: bagikan lewat Web Share (lembar Bagikan iOS: simpan ke Files/iCloud Drive),
 * atau unduh biasa bila browser tidak mendukung berbagi file.
 */
export async function shareTextFile(name: string, content: string, mimeType: string, _uti: string, title: string): Promise<void> {
  const blob = new Blob([content], { type: mimeType });
  const file = new File([blob], name, { type: mimeType });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return; // pengguna menutup lembar Bagikan
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function pickTextFile(types: string[]): Promise<string | null> {
  // Hanya tipe MIME/ekstensi yang dipahami <input accept>, bukan UTI Apple.
  const accept = types.filter((t) => t.includes('/') || t.startsWith('.'));
  const result = await DocumentPicker.getDocumentAsync({ type: accept.length ? accept : '*/*' });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  try {
    return await (asset.file ? asset.file.text() : (await fetch(asset.uri)).text());
  } finally {
    if (asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri);
  }
}
