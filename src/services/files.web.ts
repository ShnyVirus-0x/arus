/** Web: file pilihan adalah blob:/data: URL di memori browser, cukup dibaca dengan fetch. */
export async function readPickedText(uri: string): Promise<string> {
  return (await fetch(uri)).text();
}

export function discardPicked(uri: string): void {
  if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
}
