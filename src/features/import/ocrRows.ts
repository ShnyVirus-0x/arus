export interface Frame {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface OcrLine {
  text: string;
  frame?: Frame;
}

/**
 * OCR sering memecah struk menjadi kolom: "TOTAL" di blok kiri, "74.300" di blok kanan.
 * Baris yang sejajar secara vertikal digabung kembali menjadi satu baris teks.
 */
export function groupIntoRows(lines: OcrLine[]): string[] {
  if (lines.length === 0) return [];
  if (lines.some((l) => !l.frame)) return lines.map((l) => l.text);

  const sorted = [...lines].sort((a, b) => a.frame!.top - b.frame!.top);
  const rows: OcrLine[][] = [];
  for (const line of sorted) {
    const f = line.frame!;
    const center = f.top + f.height / 2;
    const row = rows.slice(-3).find((r) => {
      const rf = r[0].frame!;
      return Math.abs(rf.top + rf.height / 2 - center) < Math.min(rf.height, f.height) * 0.5;
    });
    if (row) row.push(line);
    else rows.push([line]);
  }
  return rows.map((r) => [...r].sort((a, b) => a.frame!.left - b.frame!.left).map((l) => l.text).join('  '));
}
